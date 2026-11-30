# 小黄

<p align="center">
  <img src="docs/screenshots/demo.gif" width="340" alt="小黄歪头、敲键盘并举起前爪">
</p>

小黄是一只坐在书桌后的手绘黄猫桌面宠物，支持 Windows 和 macOS。它有尖耳朵、大眼睛和金黄色的三趾前爪，会呼吸、眨眼，也会跟着桌面上的光标转动眼睛。待机时尾巴会轻摆，偶尔连续甩两下。

暖砂色桌面放着深蓝键盘、冰蓝鼠标和灰蓝鼠标垫。鼠标会跟着光标在垫子上移动、转动。敲键盘时，爪子在相邻的键之间跳动，键帽随之下沉。打开「跟随键盘敲击和鼠标点击」后，你在其他应用里打字、点鼠标，它也会跟着敲、跟着点，整个过程只在本机处理。

窗口的透明区域可以直接点到下面的应用，小黄会记住上次的位置、置顶设置和皮肤。

除了小黄，还可以换成暹罗猫皮肤「暹暹」：奶油色的身体，海豹棕的耳尖、面罩、尾巴和前爪，蓝宝石色的眼睛里有竖瞳和高光。两个皮肤共用同一套动画。

<p align="center">
  <img src="docs/screenshots/desk-closeup.png" width="540" alt="特写：小黄坐在书桌前，一只金色前爪握着鼠标，另一只搭在键盘上">
</p>

**[下载最新版本](https://github.com/MoMeak9/live2D-cat/releases/latest)**

## 安装

从 [Releases 页面](https://github.com/MoMeak9/live2D-cat/releases/latest) 下载最新版本。每个版本都附有 Windows 和 macOS 的安装包，以及用来核对下载文件的 `SHA256SUMS.txt`。

**Windows x64** 下载 `Siamese-Cat-版本号-win-x64.zip`，或选择体积更小的同名 `.7z`。完整解压后打开 `Siamese-Cat.exe`，在系统托盘的猫咪图标上点右键可打开菜单。便携版未签名。Windows 11 24H2 可以用资源管理器解压 `.7z`，其他系统可以用支持 7z 的解压工具。[Microsoft 的解压说明](https://support.microsoft.com/zh-cn/windows/experience/storage-filemanagement/zip-and-unzip-files)

**macOS**

1. 在 macOS 13 或更新版本上打开 DMG。Apple Silicon（M 系列）选 `mac-arm64.dmg`，Intel 芯片选 `mac-x64.dmg`。`mac-universal.dmg` 同时支持两种芯片，下载文件也更大。
2. 将 DMG 中的应用拖进「应用程序」，再从「应用程序」打开它。猫咪会出现在屏幕右下角。从旧版「暹暹」升级时，小黄会读取原有的位置和偏好设置。
3. 在菜单栏点击爪印，可以隐藏、显示、切换置顶、移回右下角或退出。

首次打开可能会遇到 Gatekeeper 提示。安装包使用临时签名，尚未经过 Apple 公证。若系统阻止打开，可以在尝试打开后进入「系统设置 → 隐私与安全性」，为该应用选择「仍要打开」。[Apple 的打开说明](https://support.apple.com/zh-cn/102445)

**核对下载文件**（可选） 把 `SHA256SUMS.txt` 和安装包放在同一个文件夹，在 macOS 的终端里运行 `shasum -a 256 -c SHA256SUMS.txt --ignore-missing`，显示 `OK` 即文件完整。在 Windows 上可以运行 `certutil -hashfile 文件名 SHA256`，再和 `SHA256SUMS.txt` 里对应的一行比较。

## 互动

- **拖动**猫咪可以挪位置。
- **单击**可以戳戳它的脸。小黄会顺着力道歪头、眯眼，再回到原位。
- **双击**或聚焦后按 **N**，可以让它打盹或醒来。
- 从爪印菜单选择 **让小黄敲键盘**，或聚焦后按 **T**，它会先看向键盘，左爪先按，握鼠标的右爪随后加入。换手时肩膀也会轻轻移重心，两段敲击之间会停顿一下。
- 在托盘或菜单栏勾选 **跟随键盘敲击和鼠标点击**，在其他应用打字时，单次敲击会带动猫的左爪，连续敲击会让右爪从鼠标移到键盘，双爪不时换到相邻的键上。停手后双爪归位。点击或按住鼠标主键时，爪尖会随之下压。这个选项默认关闭，隐藏或退出桌宠时会停止监听。macOS 读取系统事件计数，Windows 根据 Raw Input 的按下和抬起标志判断动作。传给动画的只有敲击、鼠标按下和松开三种信号，全程在本机处理。
- 从爪印菜单选择 **让小黄伸伸爪**，或聚焦后按 **S**，可以让它举起前爪、张开趾尖，再放回桌面。
- 在爪印菜单的 **皮肤** 里可以在小黄和暹暹之间切换，选择会被记住。
- **右键**点击猫咪能打开菜单，聚焦后按 **Esc** 可以暂时隐藏。

更多交互方式和待机动作的设计见 [docs/interaction-design.md](docs/interaction-design.md)。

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

`app/assets/yellow-cat.png` 是根据两张参考图绘制的小黄。猫咪与桌面排在 340 × 340 的舞台上，窗口显示下方的 340 × 280，猫咪的尺寸和位置在 `app/pet.css` 中设置。桌面动画由 `app/desk-scene.js` 驱动，桌面静止时循环自动停下。

- `app/skins.js` 列出所有皮肤。所有皮肤共用小黄的轮廓和 Cubism 绑定，只替换贴图、眼睛颜色和前爪配色。
- `app/model.js` 在 Cubism 变形后的猫咪贴图上合成眼白、瞳孔和眼睑。瞳孔受眼白范围裁切，合眼时眼睑收成平滑的弧线。有虹膜的皮肤会画出虹膜、深色外圈、竖瞳和两点高光。
- `app/paw-motion.js` 生成爪子的姿势：脚本化的两段敲击、跟随真实按键的敲击和伸爪。每只爪有一个常用键和几颗相邻的键，敲击之间会抬爪跳到邻键，离下一次落键太近时留在原键。
- `app/desk-paws.js` 用 SVG 按当前皮肤的配色绘制三趾前爪，肩部渐隐进胸口，轮廓保留细小的手绘起伏。快速移动时爪子略微拉长，停下时轻轻回弹。落键时趾尖向前压住键帽，和点鼠标时一样，举起时趾尖张开。
- `app/desk-props.js` 把键盘、鼠标垫和鼠标当作立在桌面上的小模型，以厘米为单位建模，再按桌面四个角推出的透视画到 canvas 上，三件道具和桌面的透视一致。键盘空格键朝向小猫，观众看到的是较高的后壁和键帽背面。按键时键帽沿高度方向下沉，只重画被按键附近的一小块；鼠标在垫子上移动、转动时按当时位置重新投影，左键按下时会下沉。
- `app/mouse-motion.js` 让鼠标以略带惯性的弹簧跟随光标，并处理按下、按住和补放点击。鼠标随握着它的前臂转动，右爪与鼠标共用同一个位移和转角。

敲击节奏同时驱动落爪、键帽下沉，以及 Cubism 的胸肩侧移和前倾。用安装了 Pillow 和 NumPy 的 Python 运行 `python3 rig/prepare-desk-art.py` 可以重建两套皮肤的贴图。原图与生成提示词见 [rig/art/README.md](rig/art/README.md)。

修改 Cubism 绑定时，使用支持 Rust 2024 的工具链运行 `rig/build-model.sh` 重建 `.moc3`。运行时使用官方 Cubism Core，第三方说明见 `app/THIRD-PARTY-NOTICES.txt`。[Cubism Core](https://docs.live2d.com/en/cubism-sdk-manual/cubism-core/) · [Ayatsuri2D 导出工具](https://github.com/Ayatsuri2D/ayatsuri_2d/blob/170d889986ede267ace09ee388bca05c8788f9b7/LICENSING.md)

## 自动构建与发布

`.github/workflows/build.yml` 在每次推送到 `master`、向 `master` 提交 PR、推送 `v*` 标签或手动运行时，并行打出全部安装包：macOS 的 universal、arm64、x64 三个 DMG，以及 Windows x64 的 ZIP 和 7z。Windows 版在 Linux 上交叉打包。每次的产物都会上传到对应的 Actions 运行记录，保留 14 天。

发布新版本时，只需修改 `package.json` 里的 `version`（例如 `npm version 0.9.1 --no-git-tag-version`），提交并推送到 `master`。流水线发现这个版本还没有对应的 `v版本号` 标签时，会在该提交上打标签，并创建 GitHub Release，附上全部安装包、`SHA256SUMS.txt` 和按提交记录生成的更新说明。版本号不变时只构建、不发布。也可以手动推送与版本号一致的 `v版本号` 标签来发布。发布使用仓库自带的令牌，不需要额外配置密钥。安装包和本地构建一样：macOS 使用临时签名、未经公证，Windows 未签名。
