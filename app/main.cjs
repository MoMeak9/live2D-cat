const { app, BrowserWindow, ipcMain, Menu, nativeImage, protocol, screen, session, Tray } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const PET_PARTITION = 'pet-window';
const PET_URL = 'pet://app/index.html';
// The window shows the lower part of a 340 × 340 stage (see pet.css).
const WIDTH = 340;
const HEIGHT = 280;
const EDGE_GAP = 18;
const DRAG_DISTANCE = 5;
const CURSOR_SAMPLE_MS = 33;
// Cat skins. Keep the ids and names in sync with app/skins.js.
const SKINS = [
  { id: 'yellow', name: '小黄', label: '小黄 · 黄猫' },
  { id: 'siamese', name: '暹暹', label: '暹暹 · 暹罗猫' },
];
const DEFAULT_SKIN = SKINS[0].id;
const ASSET_TYPES = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json'],
  ['.moc3', 'application/octet-stream'],
  ['.png', 'image/png'],
]);

let petWindow;
let tray;
let drag;
let cursorTimer;
let lastCursor;
let inputSampler;
let quitting = false;
let interactive = true;
let settings;

protocol.registerSchemesAsPrivileged([
  { scheme: 'pet', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

function settingsPath() {
  return path.join(app.getPath('userData'), 'pet-settings.json');
}

function readSettings() {
  try {
    const file = settingsPath();
    const appData = app.getPath('appData');
    // Electron puts the default profile under the app's display name.
    const source = path.dirname(file) === path.join(appData, app.getName()) && !fs.existsSync(file)
      ? path.join(appData, '暹暹', 'pet-settings.json')
      : file;
    const data = JSON.parse(fs.readFileSync(source, 'utf8'));
    return {
      alwaysOnTop: data.alwaysOnTop !== false,
      followInput: data.followInput === true,
      skin: SKINS.some(skin => skin.id === data.skin) ? data.skin : DEFAULT_SKIN,
      // Positions saved for a taller window keep the cat where it was on screen.
      position: Number.isSafeInteger(data.x) && Number.isSafeInteger(data.y)
        ? { x: data.x, y: data.y + (Number.isSafeInteger(data.height) ? data.height : 340) - HEIGHT }
        : undefined,
    };
  } catch (error) {
    if (error.code !== 'ENOENT' && !(error instanceof SyntaxError) && !(error instanceof TypeError)) {
      console.error('Could not read pet settings:', error);
    }
    return { alwaysOnTop: true, followInput: false, skin: DEFAULT_SKIN };
  }
}

function petName() {
  return (SKINS.find(skin => skin.id === settings.skin) ?? SKINS[0]).name;
}

function saveSettings() {
  if (!petWindow || petWindow.isDestroyed()) return;
  const { x, y } = petWindow.getBounds();
  const file = settingsPath();
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const { alwaysOnTop, followInput, skin } = settings;
    fs.writeFileSync(`${file}.tmp`, JSON.stringify({ x, y, height: HEIGHT, alwaysOnTop, followInput, skin }));
    fs.renameSync(`${file}.tmp`, file);
  } catch (error) {
    console.error('Could not save pet settings:', error);
  }
}

function defaultPosition() {
  const { x, y, width, height } = screen.getPrimaryDisplay().workArea;
  return { x: x + width - WIDTH - EDGE_GAP, y: y + height - HEIGHT - EDGE_GAP };
}

function fitToWorkArea(position, display = screen.getDisplayMatching({ ...position, width: WIDTH, height: HEIGHT })) {
  const { x, y, width, height } = display.workArea;
  return {
    x: Math.max(x, Math.min(position.x, x + width - WIDTH)),
    y: Math.max(y, Math.min(position.y, y + height - HEIGHT)),
  };
}

function movePet(position) {
  petWindow.setPosition(position.x, position.y);
}

function fitPet() {
  movePet(fitToWorkArea(petWindow.getBounds()));
  publishCursorPosition(true);
  saveSettings();
}

function setInteractive(enable) {
  if (enable === interactive) return;
  interactive = enable;
  petWindow.setIgnoreMouseEvents(!enable, { forward: true });
}

function startDrag() {
  if (drag) return;
  const start = screen.getCursorScreenPoint();
  const origin = petWindow.getBounds();
  const current = { moved: false, timer: null };
  drag = current;

  // Use desktop coordinates so movement stays stable while the window moves under the pointer.
  current.timer = setInterval(() => {
    const cursor = screen.getCursorScreenPoint();
    const dx = cursor.x - start.x;
    const dy = cursor.y - start.y;
    if (!current.moved && Math.hypot(dx, dy) < DRAG_DISTANCE) return;
    current.moved = true;
    if (cursor.x === current.x && cursor.y === current.y) return;
    current.x = cursor.x;
    current.y = cursor.y;
    movePet(fitToWorkArea({ x: origin.x + dx, y: origin.y + dy }, screen.getDisplayNearestPoint(cursor)));
  }, 16);
}

function stopDrag() {
  if (!drag) return;
  clearInterval(drag.timer);
  const { moved } = drag;
  drag = undefined;
  if (moved) saveSettings();
}

function publishCursorPosition(force = false) {
  if (!petWindow.isVisible()) return;
  const cursor = screen.getCursorScreenPoint();
  const { x, y } = petWindow.getContentBounds();
  const point = { x: cursor.x - x, y: cursor.y - y };
  if (!force && lastCursor?.x === point.x && lastCursor.y === point.y
    && lastCursor.screenX === cursor.x && lastCursor.screenY === cursor.y) return;
  lastCursor = { ...point, screenX: cursor.x, screenY: cursor.y };
  const { bounds } = screen.getDisplayNearestPoint(cursor);
  const normalize = (position, start, size) => Math.max(0, Math.min(1, (position - start) / Math.max(1, size - 1)));
  petWindow.webContents.send('pet:cursor-moved', {
    ...point,
    screenU: normalize(cursor.x, bounds.x, bounds.width),
    screenV: normalize(cursor.y, bounds.y, bounds.height),
  });
}

function startCursorTracking() {
  cursorTimer ??= setInterval(publishCursorPosition, CURSOR_SAMPLE_MS);
  publishCursorPosition();
}

function stopCursorTracking() {
  clearInterval(cursorTimer);
  cursorTimer = undefined;
  lastCursor = undefined;
}

function stopInputSampler() {
  const child = inputSampler;
  if (!child) return;
  inputSampler = undefined;
  child.stdin.end();
  if (!quitting) petWindow.webContents.send('pet:input-activity', 'reset');
}

function startInputSampler() {
  if (!settings.followInput || inputSampler || !petWindow.isVisible()) return;
  const windows = process.platform === 'win32';
  if (!windows && process.platform !== 'darwin') return;
  const name = windows ? 'input-activity.exe' : 'input-activity';
  const executable = app.isPackaged
    ? windows ? path.join(process.resourcesPath, name) : path.join(process.resourcesPath, '..', 'Helpers', name)
    : path.join(__dirname, '..', 'dist', 'dev', name);
  const child = spawn(executable, [], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  inputSampler = child;
  tray.setToolTip(petName());
  child.stdout.setEncoding('ascii');
  child.stdout.on('data', pulses => {
    if (inputSampler === child) petWindow.webContents.send('pet:input-activity', pulses);
  });
  const failed = () => {
    if (inputSampler !== child) return;
    stopInputSampler();
    settings.followInput = false;
    saveSettings();
    refreshTrayMenu();
    tray.setToolTip(`${petName()} · 键鼠联动暂时不可用，可在菜单中重新开启`);
    console.warn('The input activity sampler stopped unexpectedly.');
  };
  child.once('error', failed);
  child.once('exit', failed);
}

function showPet() {
  petWindow.showInactive();
  startCursorTracking();
  startInputSampler();
  refreshTrayMenu(true);
}

function hidePet() {
  stopDrag();
  stopCursorTracking();
  stopInputSampler();
  petWindow.hide();
  refreshTrayMenu(false);
}

function requestPetAction(channel) {
  if (!petWindow.isVisible()) showPet();
  petWindow.webContents.send(channel);
}

function chooseSkin(id) {
  if (settings.skin === id) return;
  settings.skin = id;
  saveSettings();
  petWindow.webContents.send('pet:skin-changed', id);
  tray.setToolTip(petName());
  refreshTrayMenu();
}

function buildPetMenu(visible = petWindow.isVisible()) {
  const name = petName();
  return Menu.buildFromTemplate([
    { label: visible ? '隐藏猫咪' : '显示猫咪', click: visible ? hidePet : showPet },
    { label: `让${name}敲键盘`, click: () => requestPetAction('pet:typing-requested') },
    { label: `让${name}伸伸爪`, click: () => requestPetAction('pet:stretch-requested') },
    {
      label: '皮肤',
      submenu: SKINS.map(skin => ({
        label: skin.label,
        type: 'radio',
        checked: settings.skin === skin.id,
        click: () => chooseSkin(skin.id),
      })),
    },
    {
      label: '跟随键盘敲击和鼠标点击',
      type: 'checkbox',
      visible: ['darwin', 'win32'].includes(process.platform),
      checked: settings.followInput,
      click: (item) => {
        settings.followInput = item.checked;
        if (item.checked) startInputSampler();
        else stopInputSampler();
        saveSettings();
        refreshTrayMenu();
      },
    },
    {
      label: '窗口置顶',
      type: 'checkbox',
      checked: settings.alwaysOnTop,
      click: (item) => {
        settings.alwaysOnTop = item.checked;
        petWindow.setAlwaysOnTop(item.checked, 'floating');
        saveSettings();
        refreshTrayMenu();
      },
    },
    {
      label: '移回屏幕右下角',
      click: () => {
        movePet(fitToWorkArea(defaultPosition(), screen.getPrimaryDisplay()));
        saveSettings();
        showPet();
      },
    },
    { type: 'separator' },
    { label: '退出', click: () => app.quit() },
  ]);
}

function refreshTrayMenu(visible) {
  if (!quitting) tray.setContextMenu(buildPetMenu(visible));
}

function popUpPetMenu() {
  stopDrag();
  buildPetMenu().popup({ window: petWindow });
}

function registerRendererControls() {
  const controls = {
    'pet:begin-drag': startDrag,
    'pet:end-drag': stopDrag,
    'pet:hide': hidePet,
    'pet:open-menu': popUpPetMenu,
    'pet:sync-cursor': () => publishCursorPosition(true),
    'pet:set-interactive': (enable) => {
      if (!drag && typeof enable === 'boolean') setInteractive(enable);
    },
  };

  const fromPet = event => event.sender === petWindow.webContents
    && event.senderFrame === petWindow.webContents.mainFrame && event.senderFrame.url === PET_URL;
  for (const [channel, handler] of Object.entries(controls)) {
    ipcMain.on(channel, (event, value) => {
      if (fromPet(event)) handler(value);
    });
  }
  // Synchronous, so the first frame already shows the saved skin. Always
  // reply: a synchronous message without a reply blocks the renderer.
  ipcMain.on('pet:get-skin', (event) => {
    event.returnValue = fromPet(event) ? settings.skin : DEFAULT_SKIN;
  });
}

function configureSession() {
  const petSession = session.fromPartition(PET_PARTITION);
  petSession.setPermissionCheckHandler(() => false);
  petSession.setPermissionRequestHandler((_contents, _permission, respond) => respond(false));
  petSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
    (_details, respond) => respond({ cancel: true }));

  petSession.protocol.handle('pet', async (request) => {
    try {
      const url = new URL(request.url);
      const resource = path.resolve(__dirname, `.${decodeURIComponent(url.pathname)}`);
      const relative = path.relative(__dirname, resource);
      const contentType = ASSET_TYPES.get(path.extname(resource));
      if (url.host !== 'app' || !relative || !contentType
        || relative.split(path.sep)[0] === '..' || path.isAbsolute(relative)) {
        return new Response(null, { status: 404 });
      }
      const contents = await fs.promises.readFile(resource);
      return new Response(contents, { headers: { 'Content-Type': contentType } });
    } catch {
      return new Response(null, { status: 404 });
    }
  });
}

function createWindow() {
  const position = fitToWorkArea(settings.position ?? defaultPosition());
  petWindow = new BrowserWindow({
    ...position,
    width: WIDTH,
    height: HEIGHT,
    title: app.getName(),
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    show: false,
    acceptFirstMouse: true,
    skipTaskbar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      partition: PET_PARTITION,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      devTools: !app.isPackaged,
    },
  });
  petWindow.setAlwaysOnTop(settings.alwaysOnTop, 'floating');
  petWindow.setVisibleOnAllWorkspaces(true, { skipTransformProcessType: true });
  petWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  petWindow.webContents.on('will-navigate', (event) => event.preventDefault());
  petWindow.webContents.on('will-frame-navigate', (event) => event.preventDefault());
  petWindow.webContents.on('will-attach-webview', (event) => event.preventDefault());
  petWindow.webContents.on('context-menu', popUpPetMenu);
  petWindow.once('ready-to-show', showPet);
  petWindow.on('blur', stopDrag);
  petWindow.on('close', (event) => {
    if (quitting) return;
    event.preventDefault();
    hidePet();
  });
}

async function startApp() {
  if (process.platform === 'darwin') app.setActivationPolicy('accessory');
  settings = readSettings();
  configureSession();
  createWindow();
  registerRendererControls();

  const icon = process.platform === 'darwin'
    ? nativeImage.createFromNamedImage('pawprint.fill', { pointSize: 15 })
    : nativeImage.createFromPath(app.isPackaged ? path.join(process.resourcesPath, 'AppIcon.ico')
      : path.join(__dirname, 'assets', 'AppIcon.ico'));
  if (process.platform === 'darwin') icon.setTemplateImage(true);
  tray = new Tray(icon);
  if (process.platform === 'darwin' && icon.isEmpty()) tray.setTitle('🐾');
  tray.setToolTip(petName());
  refreshTrayMenu();

  screen.on('display-added', fitPet);
  screen.on('display-removed', fitPet);
  screen.on('display-metrics-changed', fitPet);
  await petWindow.loadURL(PET_URL);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('before-quit', () => {
    quitting = true;
    stopDrag();
    stopCursorTracking();
    stopInputSampler();
    saveSettings();
  });
  app.on('second-instance', () => {
    if (petWindow) showPet();
  });
  app.on('activate', (_event, hasVisibleWindows) => {
    if (petWindow && !hasVisibleWindows) showPet();
  });
  app.whenReady().then(startApp).catch((error) => {
    console.error('Could not start desktop pet:', error);
    app.exit(1);
  });
}
