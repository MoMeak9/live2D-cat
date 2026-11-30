use std::{env, error::Error, fs, path::PathBuf};

use ayatsuri_format::model::{
    ArtMesh, Binding, BindingAxis, Canvas, Deformer, DeformerKind, Model, Parameter, Part,
    WarpData, flags,
};
use ayatsuri_import::{ExportVersion, from_moc3, to_moc3};

const WIDTH: f32 = 1025.0;
const HEIGHT: f32 = 1280.0;
const ROOT_PART: u32 = 0;
const TURN: &[f32] = &[-1.0, 0.0, 1.0];
const AMOUNT: &[f32] = &[0.0, 1.0];

const ANGLE_X: u32 = 0;
const ANGLE_Y: u32 = 1;
const ANGLE_Z: u32 = 2;
const BREATH: u32 = 3;
const TAIL: u32 = 4;
const BODY_LEAN: u32 = 5;
const BODY_SHIFT: u32 = 6;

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
    let shift = keys[3];
    let chest = smoothstep(650.0, 827.0, y) * (1.0 - smoothstep(880.0, 1140.0, y));
    // Between the torso and the raised tail, the transparent gap slopes left
    // toward the attachment. The face and chest stay outside the swing.
    let gap = 694.0 - (y - 735.0).max(0.0) * 0.17;
    let tail_side = smoothstep(gap - 20.0, gap + 20.0, x)
        * smoothstep(708.0, 747.0, y)
        * (1.0 - smoothstep(900.0, 1030.0, y));
    let torso = 1.0 - smoothstep(650.0, 750.0, x) * smoothstep(690.0, 763.0, y);
    let head = 1.0 - smoothstep(650.0, 825.0, y);
    let seated_pivot = (1.0 - smoothstep(765.0, 1100.0, y)) * torso;
    let tail_tip = tail_side * (1.0 - smoothstep(810.0, 972.0, y));
    // Turn about the base. The inward swing is shallower than the outward one.
    let (sin, cos) = (tail * (23.0 + 16.0 * tail)).to_radians().sin_cos();
    let tail_x = x.min(840.0) - 690.0;
    let tail_y = y - 930.0;
    (
        x + (breath * 0.052 + lean * 0.042) * chest * (x - 490.0) * torso
            + tail_tip * (tail_x * (cos - 1.0) - tail_y * sin)
            + shift * 27.0 * seated_pivot,
        y - breath * (15.0 * chest + 6.0 * head) * torso
            + 0.55 * tail_tip * (tail_y * (cos - 1.0) + tail_x * sin)
            + lean * (21.0 * chest + 10.0 * head) * torso
            + shift * 0.035 * (x - 490.0) * seated_pivot,
    )
}

fn head_pose(x: f32, y: f32, keys: &[f32]) -> (f32, f32) {
    let pan = keys[0];
    let pitch = keys[1];
    let roll = keys[2];
    let weight = 1.0 - smoothstep(655.0, 805.0, y);
    let (sin, cos) = (roll * 10.0_f32.to_radians()).sin_cos();
    let dx = x - 490.0;
    let dy = y - 624.0;
    let stretch = pan * dx * 0.055;
    let rise = pitch * 34.0 + dy * (cos - 1.0) + dx * sin;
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

fn mesh_axis(size: u32) -> Vec<f32> {
    (0..size).step_by(45).chain([size]).map(|point| point as f32).collect()
}

fn cat_mesh() -> ArtMesh {
    let columns = mesh_axis(WIDTH as u32);
    let rows = mesh_axis(HEIGHT as u32);
    let count = columns.len() * rows.len();
    let uvs: Vec<f32> = rows.iter().flat_map(|&y| {
        columns.iter().flat_map(move |&x| [x / WIDTH, y / HEIGHT])
    }).collect();
    let mut indices = Vec::new();
    for row in 0..rows.len() - 1 {
        for col in 0..columns.len() - 1 {
            let top = (row * columns.len() + col) as u16;
            let bottom = top + columns.len() as u16;
            indices.extend([top, top + 1, bottom + 1, top, bottom + 1, bottom]);
        }
    }
    ArtMesh {
        id: "ArtMeshYellowCat".into(),
        parent_part: Some(ROOT_PART),
        parent_deformer: Some(1),
        visible: true,
        enabled: true,
        texture: 0,
        flags: flags::DOUBLE_SIDED,
        blend: Default::default(),
        vertex_count: count as u32,
        positions: uvs.clone(),
        uvs,
        indices,
        masks: Vec::new(),
        binding: Binding::default(),
        opacities: vec![1.0],
        draw_orders: vec![500.0],
        blend_shapes: Vec::new(),
        clip_group: None,
        clip_inherit: false,
        multiply: Vec::new(),
        screen: Vec::new(),
        skin: None,
    }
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
            parameter("ParamTail", TURN),
            parameter("ParamBodyLean", TURN),
            parameter("ParamBodyShift", TURN),
        ],
        parts: vec![Part {
            id: "PartYellowCat".into(),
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
                &[(BREATH, AMOUNT), (TAIL, TURN), (BODY_LEAN, TURN), (BODY_SHIFT, TURN)],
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
        art_meshes: vec![cat_mesh()],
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
    fs::write(output.join("YellowCat.moc3"), bytes)?;
    Ok(())
}
