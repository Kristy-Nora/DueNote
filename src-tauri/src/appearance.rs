use tauri::{PhysicalPosition, PhysicalRect, PhysicalSize};

/// Try both sides, then above/below on narrow monitors. Keep the title bar reachable.
pub fn position(
    work: &PhysicalRect<i32, u32>,
    note: PhysicalRect<i32, u32>,
    panel: PhysicalSize<u32>,
    gap: i32,
) -> PhysicalPosition<i32> {
    let left = work.position.x;
    let top = work.position.y;
    let right = left + work.size.width.saturating_sub(panel.width) as i32;
    let bottom = top + work.size.height.saturating_sub(panel.height) as i32;
    let x = note.position.x;
    let y = note.position.y;
    let after = x + note.size.width as i32 + gap;
    let before = x - panel.width as i32 - gap;
    let below = y + note.size.height as i32 + gap;
    let above = y - panel.height as i32 - gap;
    let (px, py) = if after <= right {
        (after, y)
    } else if before >= left {
        (before, y)
    } else if below <= bottom {
        (x, below)
    } else if above >= top {
        (x, above)
    } else if after - right < left - before {
        (right, y)
    } else {
        (left, y)
    };
    PhysicalPosition::new(px.clamp(left, right), py.clamp(top, bottom))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rect(x: i32, y: i32, w: u32, h: u32) -> PhysicalRect<i32, u32> {
        PhysicalRect {
            position: PhysicalPosition::new(x, y),
            size: PhysicalSize::new(w, h),
        }
    }

    #[test]
    fn beside_note_on_a_left_hand_retina_display() {
        let work = rect(-2880, 64, 2880, 1620);
        let panel = PhysicalSize::new(688, 1024);
        let left = position(&work, rect(-600, 950, 520, 600), panel, 20);
        assert_eq!(left, PhysicalPosition::new(-1308, 660));
        let right = position(&work, rect(-2800, 80, 520, 600), panel, 20);
        assert_eq!(right, PhysicalPosition::new(-2260, 80));
    }

    #[test]
    fn beside_or_above_on_a_portrait_display() {
        let work = rect(0, 30, 640, 1000);
        let panel = PhysicalSize::new(344, 510);
        assert_eq!(position(&work, rect(150, 680, 300, 320), panel, 10), PhysicalPosition::new(150, 160));
        assert_eq!(position(&work, rect(150, 40, 300, 320), panel, 10), PhysicalPosition::new(150, 370));
    }
}
