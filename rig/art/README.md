# 手绘桌面宠物素材

| 原画 | 成品 |
| --- | --- |
| `yellow-cat-cel.png` | `app/assets/yellow-cat.png`、`app/assets/yellow-cat-base.png`、`app/assets/yellow-cat-gaze.png`、`app/assets/AppIcon.icns`、`app/assets/AppIcon.ico` |
| `yellow-cat-cel.png`（重新上色） | `app/assets/siamese-cat.png`、`app/assets/siamese-cat-base.png`、`app/assets/siamese-cat-gaze.png` |

原画由内置 ImageGen 根据用户提供的两张黄猫参考图绘制。运行 `python3 rig/prepare-desk-art.py`，使用 Pillow 和 NumPy 生成静态贴图、动画底图、眼睛遮罩和平台图标。

暹罗猫皮肤「暹暹」没有单独的原画。脚本把小黄原画的每个像素分解成黄毛、墨线和眼白三种颜色的比例，再把黄毛换成奶油色，并在耳尖、面罩、尾巴和脚上叠加海豹棕的重点色，手绘墨线和抗锯齿边缘保持不变。它的眼睛遮罩在瞳孔位置记录虹膜外圈、虹膜和竖瞳三档亮度，供 `app/model.js` 上色。

键盘、鼠标垫和鼠标由 `app/desk-props.js` 按桌面透视绘制，配色来自新的黄猫场景。`desk-props.png` 和 `mouse-perspective.png` 保留作道具造型参考。前爪由 `app/desk-paws.js` 使用同一套三趾轮廓绘制。

## 图像提示词

### 小黄

Redraw the yellow cat from the two reference images as an isolated cel for a desktop pet. Keep the rich yellow fur, nearly black hand-inked edges, angular ears, large drooping black and white eyes and small W-shaped mouth. Draw it front-facing with a compact seated body and a raised tail on the right. Leave the forelimbs for the desk animation. Use a 4:5 portrait with a transparent background.

### 桌面道具

Redraw the isolated keyboard in image 1 and the isolated diagonally oriented mouse in image 2 as two original matching 2D animation prop sprites, having the simple semi-flat hand-inked look in image 3 (style only). ONE transparent asset sheet, two distinct rows separated by generous whitespace. Upper row: wide ivory low-profile compact computer keyboard in the same front three-quarter view as image 1, centered, waxy cream to taupe filled unlettered key caps in three clearly separated rows with short spacebar and one dusty rose or light blue key, slightly irregular espresso-brown outlines, simple cel shadow and stipple, proportionally wide about 4:1. Lower row: one compact off-white wireless mouse, preserves diagonal orientation of image 2 with buttons and blue scrollwheel toward lower-left and the plain back-shell toward upper-right, same landscape 1.3:1 silhouette in the screen plane. Hand-painted muted flat pigment, warm mid-brown outlines and subtle paper stipple within shapes. Keep backside and mouse wheel clearly different at tiny sizes. No shadows extending past object, no surface, text, letters, artwork, logos, keyboard cable, decorative stickers, hand, or paws. True transparency outside BOTH original objects. Neither prop touches a canvas or row edge.

### 低视角鼠标

Draw ONE entirely new little ivory wireless computer mouse for the illustrated Siamese cat desktop animation. Reference 1 is the keyboard and its palette/ink/paper texture. Reference 2 is the existing desk scene for view/camera only; create only a single standalone mouse with true transparent alpha. IMPORTANT this mouse is for the CAT seated on the FAR side of a low table. Imagine the mouse sitting on the same slanted plane as that keyboard and mousepad, seen by the viewer at the front of the table looking gently down. The broad palm-rest end is away from the viewer, a little to the upper RIGHT. The FRONT nose with its two small clearly outlined click plates, short center seam and readable dusty-blue scroll wheel points TOWARD the viewer, slightly LOWER LEFT, following the depth axis of the pad. In picture coordinates, imagine the palm rest at (61%,25%) and nose at (37%,78%). Make the projected body a short wide, subtly asymmetrical D-shaped dome, approx width:height 1.45:1, with a softly rounded near/front rim that shows only a tiny 2D cel-shaded side wall below it. A deliberately foreshortened tabletop prop, accurate perspective, gentle horizontal slant of the near rim DOWN slightly to the right, wheel visible on the front half toward the left and DISTINCT from the seam, both buttons should read clearly. Flat muted hand-colored ivory with a light beige shadow shape and a medium espresso-brown drawn outline, same warm slightly imperfect contour as the keyboard, exceedingly subtle stipple. Cute compact recognizable mouse even at 44 pixels wide. No shiny 3D illumination, no heavy gradient. One isolated complete mouse, generous clear margins, no other objects, no paw, cat, pad, desk, letter, logo, text, or outside shadow.
