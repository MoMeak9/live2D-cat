# 手绘桌面宠物素材

| 原画 | 成品 |
| --- | --- |
| `siamese-cel.png` | `app/assets/siamese.png` |
| `desk-props.png` | `app/assets/keyboard.png` 和 `app/assets/desk-mouse.png` |
| `desk-rest-paws.png` | `app/assets/desk-rest-paws.png` 和腕部、趾尖定位数据 |
| `desk-paw-poses.png` | `app/assets/desk-paws.png` |

原画由内置 ImageGen 以原有暹罗猫和项目参考图为输入绘制。运行 `python3 rig/prepare-desk-paws.py`，使用 Pillow 按表格生成运行时贴图。移动鼠标道具时，左爪以相同的趾尖落点平移并绕其转动。按键动作使用单独绘制的抬起、前伸和落下画面。

## 图像提示词

### 暹罗猫

Restyle IMAGE 1, the original seal-point Siamese kitten, as a NEW hand-drawn cel animation sprite using only the drawing treatment of IMAGE 2: dark warm brown hand-inked contour strokes with mild irregularity, low-contrast muted dusty warm colors, broad flat fills, one or two discrete areas of cel shadows, very light dither and paperlike grain inside the colored shapes. Do not reproduce Image 2's human character or any its exact assets. The chibi subject is a real-looking four-legged cat kitten species with Siamese cream/beige fur, mocha pointed ears and muzzle, dark tail and mitts, blue open eyes with separate clearly discernible darker BLUE pupils and one small catchlight, a tiny dot nose and a small gently content cat mouth, warmth and sweet reserved expression. Entire isolated cat sitting upright, head facing front, large round forehead and pointed ears, eye centers matching Image 1, both pupils centered. Preserve Image 1's image registration, particularly the same eye centers relative to canvas, head scale and center, ear positions, chest location and right-side raised tail. Keep the neutral stance. Full body in a portrait 4:5 frame, no crop of cat, same composition as Image 1, preserve existing whitespace. Plain transparent background (true alpha), no text, blue background, furnishings, mouse, outline exterior halo, blush stickers or other subjects. 2D animation cel drawing, compact charming character with simple clean graphic shapes. Avoid photorealistic fur, visual clutter, and shiny 3D gradients.

### 桌面道具

Redraw the isolated keyboard in image 1 and the isolated diagonally oriented mouse in image 2 as two original matching 2D animation prop sprites, having the simple semi-flat hand-inked look in image 3 (style only). ONE transparent asset sheet, two distinct rows separated by generous whitespace. Upper row: wide ivory low-profile compact computer keyboard in the same front three-quarter view as image 1, centered, waxy cream to taupe filled unlettered key caps in three clearly separated rows with short spacebar and one dusty rose or light blue key, slightly irregular espresso-brown outlines, simple cel shadow and stipple, proportionally wide about 4:1. Lower row: one compact off-white wireless mouse, preserves diagonal orientation of image 2 with buttons and blue scrollwheel toward lower-left and the plain back-shell toward upper-right, same landscape 1.3:1 silhouette in the screen plane. Hand-painted muted flat pigment, warm mid-brown outlines and subtle paper stipple within shapes. Keep backside and mouse wheel clearly different at tiny sizes. No shadows extending past object, no surface, text, letters, artwork, logos, keyboard cable, decorative stickers, hand, or paws. True transparency outside BOTH original objects. Neither prop touches a canvas or row edge.

### 握鼠标和放松的前爪

Restyle the TWO independent Siamese kitten forepaw drawings in IMAGE 1 without changing their silhouettes, cropping, landmark positions, object sizes, or orientation, using IMAGE 2 for a hand-drawn anime cel animation art treatment only. Exactly original two stacked sprites with large transparent gap. Top sprite is one cream and cocoa Siamese forearm that begins at upper RIGHT and bends to reach diagonally to lower LEFT, small rounded dark toe tips at the left-most end. Bottom sprite is a separate small warm beige wrist with cocoa curling toes pointing down, shorter and more compact. Thick warm dark brown outline around external cutout, but softer thin feathered neck at the pale attachment end to blend into the kitten's shoulder. Simple warm tan flat fills, one step of warm muted shadow; subtle dither speckles inside drawn surfaces, restrained curved tiny toe strokes. No animal face, no other object, no external ground shading, no labels or divider. Uniform true transparency between and around both sprites. This is art-production clean linework for a small 2D chibi animal actor; no detailed photorealistic fur, 3D gradients or fingers.

### 抬爪和按键

Restyle the 4 independently drawn original feline forepaws of IMAGE 1 using only the graphic drawing treatment of IMAGE 2. 2×2 transparent sheet, same order, cells and positions, same paw silhouettes: relaxed top left, slightly lifted top right, forward reach bottom left, planted bottom right. Their cream taper starts at the top of each cell, three rounded dark cocoa toe bumps clearly point downward toward the viewer at the front. Keep top-side shape, same articulation and original relative sizes. Draw in a warm dark brown slightly irregular medium ink outline, flat cream and mocha fills, simple dusky tan cel shadows with sparse stippled speckles inside painted shapes. No bright gradient, individual fur hairs, grain outside the objects, no cutoffs crossing cells, no claws or paw pads, no other objects, no text or labels. Clean true alpha around each of the four discrete cells, large transparent margins and gaps.
