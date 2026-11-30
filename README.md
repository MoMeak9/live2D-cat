# 暹暹

<p align="center">
  <img src="docs/screenshots/demo.gif" width="340" alt="暹暹在书桌后敲键盘，随后握着鼠标在垫子上移动并点击">
</p>

暹暹是一只坐在书桌后的手绘暹罗猫桌面宠物，支持 Windows 和 macOS。它会呼吸、眨眼、摆尾，蓝眼睛会跟随桌面上的光标。

桌上的小键盘、鼠标垫和鼠标与桌面使用同一套透视绘制，键盘的空格键朝向小猫。它用短短胖胖的肉垫爪握着鼠标、搭着键盘：鼠标跟着你的光标在垫子上移动、转动；敲键盘时爪子在相邻的键之间跳动，键帽随之下沉，肉垫落下时轻轻压扁再弹回。打开「跟随键盘敲击和鼠标点击」后，你在其他应用里打字、点鼠标，它也会跟着敲、跟着点，整个过程只在本机处理。

窗口的透明区域可以直接点到下面的应用，暹暹会记住上次的位置和置顶设置。

<p align="center">
  <img src="docs/screenshots/desk-closeup.png" width="540" alt="特写：两只圆圆的深色肉垫爪按在朝向小猫的透视键盘上，左边是鼠标垫上的鼠标">
</p>

**[下载最新版本](https://github.com/MoMeak9/live2D-cat/releases/latest)**

## 安装

从 [Releases 页面](https://github.com/MoMeak9/live2D-cat/releases/latest) 下载最新版本。每个版本都附有 Windows 和 macOS 的安装包，以及用来核对下载文件的 `SHA256SUMS.txt`。

**Windows x64** 下载 `Siamese-Cat-版本号-win-x64.zip`，或选择体积更小的同名 `.7z`。完整解压后打开 `Siamese-Cat.exe`，在系统托盘的猫咪图标上点右键可打开菜单。便携版未签名。Windows 11 24H2 可以用资源管理器解压 `.7z`，其他系统可以用支持 7z 的解压工具。[Microsoft 的解压说明](https://support.microsoft.com/zh-cn/windows/experience/storage-filemanagement/zip-and-unzip-files)

**macOS**

1. 在 macOS 13 或更新版本上打开 DMG。Apple Silicon（M 系列）选 `mac-arm64.dmg`，Intel 芯片选 `mac-x64.dmg`。`mac-universal.dmg` 同时支持两种芯片，下载文件也更大。
2. 将「暹暹」拖进「应用程序」，再从「应用程序」打开它。猫咪会出现在屏幕右下角。
3. 在菜单栏点击爪印，可以隐藏、显示、切换置顶、移回右下角或退出。

首次打开可能会遇到 Gatekeeper 提示。安装包使用临时签名，尚未经过 Apple 公证。若系统阻止打开，可以在尝试打开后进入「系统设置 → 隐私与安全性」，针对暹暹选择「仍要打开」。[Apple 的打开说明](https://support.apple.com/zh-cn/102445)

**核对下载文件**（可选） 把 `SHA256SUMS.txt` 和安装包放在同一个文件夹，在 macOS 的终端里运行 `shasum -a 256 -c SHA256SUMS.txt --ignore-missing`，显示 `OK` 即文件完整。在 Windows 上可以运行 `certutil -hashfile 文件名 SHA256`，再和 `SHA256SUMS.txt` 里对应的一行比较。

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

Windows 默认生成 x64 ZIP。使用支持 7zip 写入的 bsdtar 时，可以执行 `npm run build:win -- 7z` 生成 x64 的 LZMA2 压缩包。系统自带的 `tar` 不是 bsdtar 时（例如 Linux），用 `BSDTAR` 环境变量指定它，例如 `BSDTAR=bsdtar npm run build:win -- 7z`。Windows 版也可以在 macOS 或 Linux 上交叉打包。

`app/assets/siamese.png` 是用内置 ImageGen 创作的暹罗猫。画面排在一个 340 × 340 的方形舞台上，窗口只显示下方的 340 × 280，猫头顶多余的空白被裁掉。猫按 `--cat-scale`（0.86）缩小，按 `--cat-raise` 抬高，让键盘和鼠标显得更大，手臂长度也更自然，这两个值在 `app/pet.css` 里。桌面上的动画分成几个模块，由 `app/desk-scene.js` 用同一个动画帧循环驱动，桌面静止时循环自动停下：

- `app/paw-motion.js` 生成爪子的姿势：脚本化的两段敲击、跟随真实按键的敲击和伸爪。每只爪有一个常用键和几颗相邻的键，敲击之间会抬爪跳到邻键，离下一次落键太近时留在原键。
- `app/desk-paws.js` 用 SVG 画两只短胖的卡通前爪。手臂是从猫肩到手腕的一段微微鼓起的软管，伸向远处的键也不会弯折或扭转；爪子顺着前臂方向，是一只从手腕顺滑鼓出、比手腕宽的椭圆圆手套，没有棱角，三颗脚趾只是前缘浅浅的隆起，暹罗猫的深色手套以圆弧"袜口"收边。手臂外侧有一道浅分色阴影，并铺着和猫身一样的细颗粒，肩部渐隐进胸口。蜷起、压扁、张开只改变同一个模板的几个尺寸，过渡时不会变形。爪子的压扁和倾斜由带一点回弹的弹簧驱动：快速移动时略微拉长，落键时压扁再弹回，横跳到邻键时趾尖会稍稍拖后。爪下有随高度变淡的软阴影。
- `app/desk-props.js` 把键盘、鼠标垫和鼠标当作立在桌面上的小模型，以厘米为单位建模，再按桌面四个角推出的透视画到 canvas 上，三件道具和桌面的透视一致。键盘空格键朝向小猫，观众看到的是较高的后壁和键帽背面。按键时键帽沿高度方向下沉，只重画被按键附近的一小块；鼠标在垫子上移动、转动时按当时位置重新投影，左键按下时会下沉。
- `app/mouse-motion.js` 让鼠标以略带惯性的弹簧跟随光标，并处理按下、按住和补放点击。鼠标随握着它的前臂转动，右爪与鼠标共用同一个位移和转角。

敲击节奏同时驱动落爪、键帽下沉，以及 Cubism 的胸肩侧移和前倾。用安装了 Pillow 的 Python 运行 `python3 rig/prepare-desk-art.py` 可以重建猫咪贴图。原图与生成提示词见 [rig/art/README.md](rig/art/README.md)。

修改 Cubism 绑定时，使用 Rust 工具链运行 `rig/build-model.sh` 重建 `.moc3`。运行时使用官方 Cubism Core，第三方说明见 `app/THIRD-PARTY-NOTICES.txt`。[Cubism Core](https://docs.live2d.com/en/cubism-sdk-manual/cubism-core/) · [Ayatsuri2D 导出工具](https://github.com/Ayatsuri2D/ayatsuri_2d/blob/170d889986ede267ace09ee388bca05c8788f9b7/LICENSING.md)

## 自动构建与发布

`.github/workflows/build.yml` 在每次推送到 `master`、向 `master` 提交 PR、推送 `v*` 标签或手动运行时，并行打出全部安装包：macOS 的 universal、arm64、x64 三个 DMG，以及 Windows x64 的 ZIP 和 7z。Windows 版在 Linux 上交叉打包。每次的产物都会上传到对应的 Actions 运行记录，保留 14 天。

发布新版本时，只需修改 `package.json` 里的 `version`（例如 `npm version 0.9.1 --no-git-tag-version`），提交并推送到 `master`。流水线发现这个版本还没有对应的 `v版本号` 标签时，会在该提交上打标签，并创建 GitHub Release，附上全部安装包、`SHA256SUMS.txt` 和按提交记录生成的更新说明。版本号不变时只构建、不发布。也可以手动推送与版本号一致的 `v版本号` 标签来发布。发布使用仓库自带的令牌，不需要额外配置密钥。安装包和本地构建一样：macOS 使用临时签名、未经公证，Windows 未签名。
