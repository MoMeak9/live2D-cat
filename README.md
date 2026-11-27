# 暹暹

暹暹是一只从斜桌后探头的手绘暹罗猫。它会呼吸、眨眼，蓝眼睛会跟随整个 macOS 桌面上的光标。左侧的小鼠标随着光标在垫上滑动，搭在鼠标上的前爪一起移动。键盘固定在右侧。透明区域可以点击到下方的应用，暹暹会记住上次的位置和置顶设置。

## 安装

1. 在 macOS 13 或更新版本上打开 DMG。
2. 将「暹暹」拖进「应用程序」，再从「应用程序」打开它。猫咪会出现在屏幕右下角。
3. 在菜单栏点击爪印，可以隐藏、显示、切换置顶、移回右下角或退出。

通用 DMG 同时包含 Apple Silicon 和 Intel 架构。首次打开可能会遇到 Gatekeeper 提示。此本地构建使用临时签名，尚未经过 Apple 公证。若系统阻止打开，可以在尝试打开后进入「系统设置 → 隐私与安全性」，针对暹暹选择「仍要打开」。[Apple 的打开说明](https://support.apple.com/zh-cn/102445)

## 互动

- **拖动**猫咪可以挪位置。
- **单击**可以摸摸它，猫咪会冒出爱心。
- **双击**或聚焦后按 **N**，可以让它打盹或醒来。
- 从爪印菜单选择 **让暹暹敲键盘**，或聚焦后按 **T**，它会在两个固定键位交替轻点，停一拍再接着敲。
- 从爪印菜单选择 **让暹暹伸伸爪**，或聚焦后按 **S**，可以让它收爪、探一下，再回到原位。
- **右键**点击猫咪能打开菜单，聚焦后按 **Esc** 可以暂时隐藏。

## 本地构建

需要 macOS 和 Node.js 22.12 或更新版本。启动后模型和纹理均从本地读取。

```sh
npm ci
npm start
npm run build:mac
```

DMG 位于 `dist/`。如需单独打包指定架构，可以执行 `npm run build:mac -- arm64` 或 `npm run build:mac -- x64`。

`app/assets/siamese.png`、`app/assets/keyboard.png` 和 `app/assets/desk-mouse.png` 是用内置 ImageGen 创作的暹罗猫、键盘和鼠标。前爪采用独立的卡通轮廓，鼠标上的左爪和鼠标使用同一个移动偏移。按键采用定点的抬爪、落爪姿势。用安装了 Pillow 的 Python 运行 `python3 rig/prepare-desk-art.py` 可以重建猫咪和道具贴图。原图与生成提示词见 [rig/art/README.md](rig/art/README.md)。

修改 Cubism 绑定时，使用 Rust 工具链运行 `rig/build-model.sh` 重建 `.moc3`。运行时使用官方 Cubism Core，第三方说明见 `app/THIRD-PARTY-NOTICES.txt`。[Cubism Core](https://docs.live2d.com/en/cubism-sdk-manual/cubism-core/) · [Ayatsuri2D 导出工具](https://github.com/Ayatsuri2D/ayatsuri_2d/blob/170d889986ede267ace09ee388bca05c8788f9b7/LICENSING.md)
