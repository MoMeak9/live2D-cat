use std::{env, error::Error, fs, path::PathBuf};

use ayatsuri_format::model::{
    ArtMesh, Binding, BindingAxis, Canvas, Deformer, DeformerKind, Model, Parameter, Part,
    WarpData, flags,
};
use ayatsuri_import::{ExportVersion, from_moc3, to_moc3};

const WIDTH: f32 = 1025.0;
const HEIGHT: f32 = 1280.0;
const BODY_SEAM_Y: u32 = 740;
const ROOT_PART: u32 = 0;
const TURN: &[f32] = &[-1.0, 0.0, 1.0];
const AMOUNT: &[f32] = &[0.0, 1.0];

const ANGLE_X: u32 = 0;
const ANGLE_Y: u32 = 1;
const ANGLE_Z: u32 = 2;
const BREATH: u32 = 3;
const BLINK: u32 = 4;
const TAIL: u32 = 5;
const EYE_X: u32 = 6;
const EYE_Y: u32 = 7;
const PAW_OVERLAY: u32 = 8;
const BODY_LEAN: u32 = 9;

fn parameter(id: &str, keys: &[f32]) -> Parameter {
    Parameter {
        id: id.into(),
        min: keys[0],
        max: keys[keys.len() - 1],
        default: 0.0,
        repeat: false,
        decimals: 4,
        blend_shape: false,
    }
}

fn binding(axes: &[(u32, &[f32])]) -> Binding {
    Binding {
        axes: axes
            .iter()
            .map(|&(parameter, keys)| BindingAxis {
                parameter,
                keys: keys.to_vec(),
            })
            .collect(),
        ..Binding::default()
    }
}

fn smoothstep(start: f32, end: f32, value: f32) -> f32 {
    let t = ((value - start) / (end - start)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

// The first binding axis varies fastest in Cubism's keyform arrays.
fn key_values(axes: &[(u32, &[f32])], mut keyform: usize) -> Vec<f32> {
    axes.iter()
        .map(|(_, keys)| {
            let value = keys[keyform % keys.len()];
            keyform /= keys.len();
            value
        })
        .collect()
}

fn warp(
    id: &str,
    parent: Option<u32>,
    axes: &[(u32, &[f32])],
    cols: u32,
    rows: u32,
    pose: impl Fn(f32, f32, &[f32]) -> (f32, f32),
) -> Deformer {
    let binding = binding(axes);
    let count = binding.keyform_count();
    let mut positions = Vec::with_capacity(count * ((rows + 1) * (cols + 1) * 2) as usize);
    for keyform in 0..count {
        let keys = key_values(axes, keyform);
        for row in 0..=rows {
            let y = HEIGHT * row as f32 / rows as f32;
            for col in 0..=cols {
                let x = WIDTH * col as f32 / cols as f32;
                let (x, y) = pose(x, y, &keys);
                let point = if parent.is_some() {
                    [x / WIDTH, y / HEIGHT]
                } else {
                    [(x - WIDTH / 2.0) / HEIGHT, (y - HEIGHT / 2.0) / HEIGHT]
                };
                positions.extend(point);
            }
        }
    }
    Deformer {
        id: id.into(),
        parent_part: Some(ROOT_PART),
        parent_deformer: parent,
        visible: true,
        enabled: true,
        binding,
        kind: DeformerKind::Warp(WarpData {
            rows,
            cols,
            quad: true,
            opacities: vec![1.0; count],
            positions,
        }),
        multiply: Vec::new(),
        screen: Vec::new(),
        blend_shapes: Vec::new(),
    }
}

fn body_pose(x: f32, y: f32, keys: &[f32]) -> (f32, f32) {
    let breath = keys[0];
    let tail = keys[1];
    let lean = keys[2];
    let chest = smoothstep(490.0, 720.0, y) * (1.0 - smoothstep(900.0, 1100.0, y));
    let torso = 1.0 - smoothstep(600.0, 805.0, x);
    let head = 1.0 - smoothstep(465.0, 685.0, y);
    let shoulders = smoothstep(490.0, 710.0, y) * (1.0 - smoothstep(845.0, 1120.0, y));
    let head_lean = head * smoothstep(0.0, 112.0, y);
    let tail_height = 1.0 - smoothstep(565.0, 1120.0, y);
    let tail_tip = smoothstep(687.0, 828.0, x) * tail_height;
    (
        x + (breath * 0.055 * chest + lean * 0.047 * shoulders) * (x - 405.0) * torso
            + tail * 51.0 * tail_tip,
        y - breath * (17.0 * chest + 4.0 * head) * torso
            + tail * 14.0 * tail_tip
            + lean * (20.0 * shoulders + 11.0 * head_lean) * torso,
    )
}

fn head_pose(x: f32, y: f32, keys: &[f32]) -> (f32, f32) {
    let pan = keys[0];
    let pitch = keys[1];
    let roll = keys[2];
    let weight = (1.0 - smoothstep(515.0, 731.0, y)) * (1.0 - smoothstep(655.0, 830.0, x));
    let (sin, cos) = (roll * 6.0_f32.to_radians()).sin_cos();
    let dx = x - 405.0;
    let dy = y - 475.0;
    let stretch = pan * dx * 0.055;
    let rise = pitch * 17.0 + dy * (cos - 1.0) + dx * sin;
    // Keep the ear tips inside the transparent margin at maximum upward tilt.
    let vertical = if rise < 0.0 {
        rise * (y / 60.0).min(1.0)
    } else {
        rise
    };
    (
        x + weight * (pan * 24.0 + stretch + dx * (cos - 1.0) - dy * sin),
        y + weight * vertical,
    )
}

fn blink_displacement(x: f32, y: f32, center_x: f32, center_y: f32, tilt: f32) -> f32 {
    let horizontal = 1.0 - smoothstep(46.0, 73.0, (x - center_x).abs());
    let eye_line = center_y + (x - center_x) * tilt;
    let offset = y - eye_line;
    let extent = 47.0;
    let compression = 0.991;
    let displaced = if offset.abs() <= extent {
        offset * compression
    } else {
        extent.copysign(offset) * compression * (1.0 - smoothstep(extent, 87.0, offset.abs()))
    };
    -horizontal * displaced
}

fn iris_weight(x: f32, y: f32, center_x: f32, center_y: f32) -> f32 {
    let dx = (x - center_x) / 43.0;
    let dy = (y - center_y) / 37.0;
    1.0 - smoothstep(0.16, 1.05, dx.hypot(dy))
}

fn eyes_pose(x: f32, y: f32, keys: &[f32]) -> (f32, f32) {
    let (left_x, left_y) = (303.0, 366.0);
    let (right_x, right_y) = (500.0, 372.0);
    let iris = iris_weight(x, y, left_x, left_y) + iris_weight(x, y, right_x, right_y);
    let blink = keys[2];
    let look = iris * (1.0 - blink);
    let close = blink_displacement(x, y, left_x, left_y, 0.082)
        + blink_displacement(x, y, right_x, right_y, -0.082);
    (
        x + keys[0] * 16.0 * look,
        y + keys[1] * 12.0 * look + blink * close,
    )
}

fn mesh_axis(
    range: std::ops::RangeInclusive<u32>,
    step: usize,
    detailed: &[(std::ops::Range<u32>, usize)],
) -> Vec<f32> {
    let mut pixels: Vec<_> = range.clone().step_by(step).collect();
    for (range, step) in detailed {
        pixels.extend(range.clone().step_by(*step));
    }
    pixels.push(*range.end());
    pixels.sort_unstable();
    pixels.dedup();
    pixels.into_iter().map(|point| point as f32).collect()
}

fn texture_mesh(
    id: &str,
    texture: u32,
    columns: &[f32],
    rows: &[f32],
    axes: &[(u32, &[f32])],
    opacities: impl Iterator<Item = f32>,
    pose: impl Fn(f32, f32, &[f32]) -> (f32, f32),
) -> ArtMesh {
    let count = columns.len() * rows.len();
    let binding = binding(axes);
    let keyforms = binding.keyform_count();
    let points = rows
        .iter()
        .flat_map(|&y| columns.iter().map(move |&x| (x, y)));
    let uvs = points
        .clone()
        .flat_map(|(x, y)| [x / WIDTH, y / HEIGHT])
        .collect();
    let mut positions = Vec::with_capacity(count * 2 * keyforms);
    let mut indices = Vec::new();
    for keyform in 0..keyforms {
        let keys = key_values(axes, keyform);
        positions.extend(points.clone().flat_map(|(x, y)| {
            let (x, y) = pose(x, y, &keys);
            [x / WIDTH, y / HEIGHT]
        }));
    }
    for row in 0..rows.len() - 1 {
        for col in 0..columns.len() - 1 {
            let top = (row * columns.len() + col) as u16;
            let bottom = top + columns.len() as u16;
            indices.extend([top, top + 1, bottom + 1, top, bottom + 1, bottom]);
        }
    }
    ArtMesh {
        id: id.into(),
        parent_part: Some(ROOT_PART),
        parent_deformer: Some(1),
        visible: true,
        enabled: true,
        texture,
        flags: flags::DOUBLE_SIDED,
        blend: Default::default(),
        vertex_count: count as u32,
        uvs,
        indices,
        masks: Vec::new(),
        binding,
        opacities: opacities.take(keyforms).collect(),
        draw_orders: vec![500.0; keyforms],
        positions,
        blend_shapes: Vec::new(),
        clip_group: None,
        clip_inherit: false,
        multiply: Vec::new(),
        screen: Vec::new(),
        skin: None,
    }
}

fn cat_meshes() -> Vec<ArtMesh> {
    let columns = mesh_axis(0..=WIDTH as u32, 52, &[(220..575, 5)]);
    let upper_rows = mesh_axis(0..=BODY_SEAM_Y, 52, &[(273..465, 5)]);
    let lower_rows = mesh_axis(BODY_SEAM_Y..=HEIGHT as u32, 35, &[]);
    let overlay = [(PAW_OVERLAY, AMOUNT)];
    let rest = |x, y, _: &[f32]| (x, y);
    vec![
        texture_mesh(
            "ArtMeshSiameseUpper",
            0,
            &columns,
            &upper_rows,
            &[(EYE_X, TURN), (EYE_Y, TURN), (BLINK, AMOUNT)],
            std::iter::repeat(1.0),
            eyes_pose,
        ),
        // Both lower textures share a boundary with the upper mesh and use the
        // same head/body deformers. A binary parameter switches the artwork.
        texture_mesh(
            "ArtMeshSiameseLowerRest",
            0,
            &columns,
            &lower_rows,
            &overlay,
            [1.0, 0.0].into_iter(),
            rest,
        ),
        texture_mesh(
            "ArtMeshSiameseLowerBody",
            1,
            &columns,
            &lower_rows,
            &overlay,
            [0.0, 1.0].into_iter(),
            rest,
        ),
        // Vertex order: left shoulder, right shoulder, and corresponding
        // points directly below. The sprite compositor uses those tangents.
        texture_mesh(
            "ArtMeshPawAnchors",
            0,
            &[309.0, 463.0],
            &[819.0, 886.0],
            &[],
            std::iter::once(0.0),
            rest,
        ),
    ]
}

fn model() -> Model {
    Model {
        canvas: Canvas {
            pixels_per_unit: HEIGHT,
            origin_x: WIDTH / 2.0,
            origin_y: HEIGHT / 2.0,
            width: WIDTH,
            height: HEIGHT,
        },
        parameters: vec![
            parameter("ParamAngleX", TURN),
            parameter("ParamAngleY", TURN),
            parameter("ParamAngleZ", TURN),
            parameter("ParamBreath", AMOUNT),
            parameter("ParamEyeBlink", AMOUNT),
            parameter("ParamTail", TURN),
            parameter("ParamEyeBallX", TURN),
            parameter("ParamEyeBallY", TURN),
            parameter("ParamPawOverlay", AMOUNT),
            parameter("ParamBodyLean", TURN),
        ],
        parts: vec![Part {
            id: "PartSiamese".into(),
            parent_part: None,
            visible: true,
            enabled: true,
            binding: Binding::default(),
            draw_orders: vec![500.0],
            offscreen: None,
            blend_shapes: Vec::new(),
        }],
        deformers: vec![
            warp(
                "WarpBody",
                None,
                &[(BREATH, AMOUNT), (TAIL, TURN), (BODY_LEAN, TURN)],
                14,
                18,
                body_pose,
            ),
            warp(
                "WarpHead",
                Some(0),
                &[(ANGLE_X, TURN), (ANGLE_Y, TURN), (ANGLE_Z, TURN)],
                14,
                18,
                head_pose,
            ),
        ],
        art_meshes: cat_meshes(),
        ..Model::default()
    }
}

fn main() -> Result<(), Box<dyn Error>> {
    let output = env::args_os()
        .nth(1)
        .map(PathBuf::from)
        .ok_or("missing output directory")?;
    let model = model();
    let bytes = to_moc3(&model, ExportVersion::V4_02)?;
    let decoded = from_moc3(&bytes)?;
    assert_eq!(decoded.parameters.len(), model.parameters.len());
    assert_eq!(decoded.deformers.len(), model.deformers.len());
    assert_eq!(decoded.art_meshes.len(), model.art_meshes.len());
    for (actual, expected) in decoded.art_meshes.iter().zip(model.art_meshes) {
        assert_eq!(actual.id, expected.id);
        assert_eq!(actual.vertex_count, expected.vertex_count);
        assert_eq!(actual.texture, expected.texture);
    }
    fs::create_dir_all(&output)?;
    fs::write(output.join("Siamese.moc3"), bytes)?;
    Ok(())
}
