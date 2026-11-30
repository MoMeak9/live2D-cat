# 暹暹

暹暹是一只从斜桌后探头的手绘暹罗猫。它会呼吸、眨眼，蓝眼睛会跟随桌面上的光标。猫自己的右爪握着画面左侧的鼠标，左爪轻搭键盘。空格键朝向小猫。透明区域可以点击到下方的应用，暹暹会记住上次的位置和置顶设置。

## 安装

**Windows x64** 下载 `Siamese-Cat-版本号-win-x64.zip`，或选择体积更小的同名 `.7z`。完整解压后打开 `Siamese-Cat.exe`，在系统托盘的猫咪图标上点右键可打开菜单。便携版未签名。Windows 11 24H2 可以用资源管理器解压 `.7z`，其他系统可以用支持 7z 的解压工具。[Microsoft 的解压说明](https://support.microsoft.com/zh-cn/windows/experience/storage-filemanagement/zip-and-unzip-files)

**macOS**

1. 在 macOS 13 或更新版本上打开 DMG。Apple Silicon（M 系列）选 `mac-arm64.dmg`，Intel 芯片选 `mac-x64.dmg`。`mac-universal.dmg` 同时支持两种芯片，下载文件也更大。
2. 将「暹暹」拖进「应用程序」，再从「应用程序」打开它。猫咪会出现在屏幕右下角。
3. 在菜单栏点击爪印，可以隐藏、显示、切换置顶、移回右下角或退出。

首次打开可能会遇到 Gatekeeper 提示。此本地构建使用临时签名，尚未经过 Apple 公证。若系统阻止打开，可以在尝试打开后进入「系统设置 → 隐私与安全性」，针对暹暹选择「仍要打开」。[Apple 的打开说明](https://support.apple.com/zh-cn/102445)

## 互动

- **拖动**猫咪可以挪位置。
- **单击**可以摸摸它。猫咪会朝手指轻蹭、低头眯眼，肩膀随之放松，再慢慢抬头。
- **双击**或聚焦后按 **N**，可以让它打盹或醒来。
- 从爪印菜单选择 **让暹暹敲键盘**，或聚焦后按 **T**，它会先看向键盘，左爪先按，握鼠标的右爪随后加入。换手时肩膀也会轻轻移重心，两段敲击之间会停顿一下。
- 在托盘或菜单栏勾选 **跟随键盘敲击和鼠标点击**，在其他应用打字时，单次敲击会带动猫的左爪，连续敲击会让右爪从鼠标移到键盘，双爪不时换到相邻的键上。停手后双爪归位。点击或按住鼠标主键时，爪尖会随之下压。这个选项默认关闭，隐藏或退出桌宠时会停止监听。macOS 读取系统事件计数，Windows 根据 Raw Input 的按下和抬起标志判断动作。传给动画的只有敲击、鼠标按下和松开三种信号，全程在本机处理。
- 从爪印菜单选择 **让暹暹伸伸爪**，或聚焦后按 **S**，可以让它收爪、探一下，再回到原位。
- **右键**点击猫咪能打开菜单，聚焦后按 **Esc** 可以暂时隐藏。

## 本地构建

需要 Node.js 22.12 或更新版本。macOS 本地开发和打包需要 Xcode Command Line Tools，Windows x64 本地开发或交叉打包 Windows 版需要 Go 和支持 ZIP 的 bsdtar（macOS 和新版 Windows 自带）。安装成品后，模型、纹理和输入组件均从本地读取。

```sh
npm ci
npm start
```

根据目标系统运行打包命令，产物位于 `dist/`。

```sh
npm run build:mac
npm run build:win
```

macOS 默认生成通用 DMG，也可以执行 `npm run build:mac -- arm64` 或 `npm run build:mac -- x64` 生成单架构 DMG。DMG 使用 ULMO（LZMA）压缩。

Windows 默认生成 x64 ZIP。使用支持 7zip 写入的 bsdtar 时，可以执行 `npm run build:win -- 7z` 生成 x64 的 LZMA2 压缩包。

`app/assets/siamese.png`、`app/assets/keyboard.png` 和 `app/assets/desk-mouse.png` 是用内置 ImageGen 创作的暹罗猫、键盘和鼠标。桌面上的动画分成几个模块，由 `app/desk-scene.js` 用同一个动画帧循环驱动，桌面静止时循环自动停下：

- `app/paw-motion.js` 生成爪子的姿势：脚本化的两段敲击、跟随真实按键的敲击和伸爪。每只爪有一个常用键和几颗相邻的键，敲击之间会抬爪跳到邻键，离下一次落键太近时留在原键。
- `app/desk-paws.js` 用 SVG 画两只前爪。掌面和手腕连成一块不透明的色面，毛色与猫身一致，手臂在桌沿以上渐隐进胸口。趾线随握持、抬起和落键的轮廓连续变化，爪下有随高度变淡的软阴影。
- `app/keyboard-view.js` 在 canvas 上逐像素绘制朝向小猫的透视键盘面，任何设备像素比下都清晰，每颗键帽可以单独按下。爪子按到哪颗键，哪颗键就随落爪深度下沉，重击时整块键盘轻轻一顿。
- `app/mouse-motion.js` 让鼠标以略带惯性的弹簧跟随光标，并处理按下、按住和补放点击。鼠标随握着它的前臂转动，右爪与鼠标共用同一个位移和转角。

敲击节奏同时驱动落爪、键帽下沉，以及 Cubism 的胸肩侧移和前倾。用安装了 Pillow 的 Python 运行 `python3 rig/prepare-desk-art.py` 可以重建猫咪和道具贴图。原图与生成提示词见 [rig/art/README.md](rig/art/README.md)。

修改 Cubism 绑定时，使用 Rust 工具链运行 `rig/build-model.sh` 重建 `.moc3`。运行时使用官方 Cubism Core，第三方说明见 `app/THIRD-PARTY-NOTICES.txt`。[Cubism Core](https://docs.live2d.com/en/cubism-sdk-manual/cubism-core/) · [Ayatsuri2D 导出工具](https://github.com/Ayatsuri2D/ayatsuri_2d/blob/170d889986ede267ace09ee388bca05c8788f9b7/LICENSING.md)
