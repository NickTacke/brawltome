//! The tray icon, made once for every size Windows shows it at, because the logo blurs when Windows shrinks it.

use tauri::image::Image;

const UNSCALED_SIZE_PX: f64 = 16.0;

/// smallest first, one for every display scale Windows offers from 100 to 400 %
const PICTURES: [(u32, &[u8]); 10] = [
    (16, include_bytes!("../icons/tray/16.png")),
    (20, include_bytes!("../icons/tray/20.png")),
    (24, include_bytes!("../icons/tray/24.png")),
    (28, include_bytes!("../icons/tray/28.png")),
    (32, include_bytes!("../icons/tray/32.png")),
    (36, include_bytes!("../icons/tray/36.png")),
    (40, include_bytes!("../icons/tray/40.png")),
    (48, include_bytes!("../icons/tray/48.png")),
    (56, include_bytes!("../icons/tray/56.png")),
    (64, include_bytes!("../icons/tray/64.png")),
];

pub fn tray_icon(scale_factor: f64) -> tauri::Result<Image<'static>> {
    let (_, picture) = picture_for(scale_factor);

    Image::from_bytes(picture)
}

/// a scale without its own picture gets the next larger one, since shrinking looks better than stretching
fn picture_for(scale_factor: f64) -> (u32, &'static [u8]) {
    let shown_size_px = (UNSCALED_SIZE_PX * scale_factor).round() as u32;
    let largest = PICTURES[PICTURES.len() - 1];

    PICTURES
        .into_iter()
        .find(|(size_px, _)| *size_px >= shown_size_px)
        .unwrap_or(largest)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_display_scale_has_its_own_picture() {
        let scales = [1.0, 1.25, 1.5, 1.75, 2.0, 2.25, 2.5, 3.0, 3.5, 4.0];
        let sizes = scales.map(|scale_factor| picture_for(scale_factor).0);

        assert_eq!(sizes, [16, 20, 24, 28, 32, 36, 40, 48, 56, 64]);
    }

    #[test]
    fn other_scales_get_the_next_larger_picture() {
        assert_eq!(picture_for(1.1).0, 20);
        assert_eq!(picture_for(2.4).0, 40);
        assert_eq!(picture_for(5.0).0, 64);
    }

    #[test]
    fn every_picture_has_the_size_it_is_listed_under() {
        for (size_px, picture) in PICTURES {
            let image = Image::from_bytes(picture).expect("the picture is a png");

            assert_eq!((image.width(), image.height()), (size_px, size_px));
        }
    }
}
