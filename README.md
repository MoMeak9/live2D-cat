# 暹暹

暹暹是一只住在 macOS 桌面上的暹罗猫。它会呼吸、眨眼、摆尾，蓝眼睛会跟随整个桌面上的光标。它面前一直摆着配套的键盘和鼠标，偶尔也会伸伸前爪。透明区域可以点击到下方的应用，暹暹会记住上次的位置和置顶设置。

## 安装

1. 在 macOS 13 或更新版本上打开 DMG。
2. 将「暹暹」拖进「应用程序」，再从「应用程序」打开它。猫咪会出现在屏幕右下角。
3. 在菜单栏点击爪印，可以隐藏、显示、切换置顶、移回右下角或退出。

通用 DMG 同时包含 Apple Silicon 和 Intel 架构。首次打开可能会遇到 Gatekeeper 提示。此本地构建使用临时签名，尚未经过 Apple 公证。若系统阻止打开，可以在尝试打开后进入「系统设置 → 隐私与安全性」，针对暹暹选择「仍要打开」。[Apple 的打开说明](https://support.apple.com/zh-cn/102445)

## 互动

- **拖动**猫咪可以挪位置。
- **单击**可以摸摸它，猫咪会冒出爱心。
- **双击**或聚焦后按 **N**，可以让它打盹或醒来。
- 从爪印菜单选择 **让暹暹敲键盘**，或聚焦后按 **T**，它会低头伸爪，轮流按键，然后收回前爪。
- 从爪印菜单选择 **让暹暹伸伸爪**，或聚焦后按 **S**，可以让它伸出前爪再慢慢收回来。
- **右键**点击猫咪能打开菜单，聚焦后按 **Esc** 可以暂时隐藏。

## 本地构建

需要 macOS 和 Node.js 22.12 或更新版本。启动后模型和纹理均从本地读取。

```sh
npm ci
npm start
npm run build:mac
```

DMG 位于 `dist/`。如需单独打包指定架构，可以执行 `npm run build:mac -- arm64` 或 `npm run build:mac -- x64`。

`app/assets/siamese.png`、`app/assets/keyboard.png` 和 `app/assets/desk-mouse.png` 是用内置 ImageGen 创作的暹罗猫、键盘和鼠标。前爪的弯曲、前伸和落爪使用独立绘制的图层，跟随 Cubism 模型的肩部锚点运动。重新配准这些图层时，可用安装了 Pillow 的 Python 运行 `python3 rig/prepare-paw-art.py`。前爪原图和生成提示词见 [rig/art/README.md](rig/art/README.md)。

修改 Cubism 绑定时，使用 Rust 工具链运行 `rig/build-model.sh` 重建 `.moc3`。运行时使用官方 Cubism Core，第三方说明见 `app/THIRD-PARTY-NOTICES.txt`。[Cubism Core](https://docs.live2d.com/en/cubism-sdk-manual/cubism-core/) · [Ayatsuri2D 导出工具](https://github.com/Ayatsuri2D/ayatsuri_2d/blob/170d889986ede267ace09ee388bca05c8788f9b7/LICENSING.md)

<details>
<summary>ImageGen 提示词</summary>

**暹罗猫**

Create original raster artwork for a macOS Live2D desktop pet. One adorable seal-point Siamese kitten in seated pose, facing nearly straight at camera, its own right side only very slightly visible, tail curved to viewer's right with tip raised. Warm ivory fur, distinctive dark espresso ears, muzzle mask, sock paws and tail, brilliant sapphire blue open eyes, pinkish-brown small nose, fine short whiskers. Soft hand-painted modern animation key art, with dimensional softly shaded fur, clean crisp single silhouette, charming compact proportions and anatomical consistency. Full body from ears to paws and tail with 7% clear margin on all sides, centered, large square composition, truly transparent alpha outside the cat, no floor shadow, no props, no text, no frame. The head is distinctly separated from the body by a natural chin, both blue eyes clearly visible and front paws separate enough to read at 250 pixels tall. Full color polished commercial-quality game character art. Generate one finished cat, not a character sheet.

**小键盘**

Create one isolated miniature desktop computer keyboard prop with transparent alpha for the tiny seated Siamese cat desktop pet, a hand-painted realistic 2D animation asset. Centered straight-on symmetric view from slightly above its front edge, showing keytops and the low front case wall, no horizontal yaw, long edges exactly horizontal. Very wide short squat footprint, target silhouette width to apparent height around 4.8:1. Compact warm ivory case, small mushroom-beige rounded keys in three rows, space bar, a single muted sky-blue accent key, softly shaded ceramic or matte plastic finish. Subtle believable 3D perspective, large readable keys at 120px icon width. Midcentury cream and cool blue palette to fit warm cream fur and sapphire eyes. Single object without cable, monitor, hands, lettering, text, logo, floor or shadow outside the silhouette. Landscape composition, complete freestanding shape centered with transparent padding, no white or colored backdrop. Only the keyboard without the cat.

**小鼠标**

Create a single small wireless computer mouse as a transparent PNG game asset, matching a hand-painted realistic miniature desktop keyboard: warm ivory matte ceramic/plastic case, subtle warm beige shadow under its curved body, split gently rounded left and right cream-click buttons, one muted sky-blue scroll wheel. Camera directly in front of it and slightly above the front edge, looking down at about 45 degrees, axial symmetric, no yaw, scheme matching a cozy desktop pet's cream keyboard with one light slate-blue key. The narrower end where the scroll wheel is should be farther from the viewer at the top; the visible front near rim is rounded, naturally foreshortened. Shape compact, visual width to height roughly 0.82, no secondary details at tiny icon size. Soft realistic hand-painted shading, a single isolated object with truly transparent alpha surrounding its silhouette. No floor, no surface shadow outside the object, no hands, no cable, no lettering, no brand logo. Centered full silhouette with safe margins in a square composition.

</details>
