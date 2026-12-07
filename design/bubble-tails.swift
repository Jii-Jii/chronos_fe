// Draws the tails of the app's 3D chat bubbles (mobile/src/components/main/ClayBubble.tsx).
// The bubble body is plain styles; each tail is a small picture laid over its bottom edge, shaded as one
// shape with the body so there is no seam. Keep the colours in step with src/theme/colors.ts.
//
//   xcrun swiftc -O bubble-tails.swift -o /tmp/bubble-tails && /tmp/bubble-tails ../mobile/assets/images/bubble
import CoreGraphics
import Foundation
import ImageIO

let scale: CGFloat = 3
let space = CGColorSpace(name: CGColorSpace.sRGB)!

func color(_ hex: Int, _ alpha: CGFloat = 1) -> CGColor {
    CGColor(colorSpace: space, components: [CGFloat(hex >> 16 & 255) / 255, CGFloat(hex >> 8 & 255) / 255, CGFloat(hex & 255) / 255, alpha])!
}

struct Tone { let face, glow, shade, drop: CGColor }
let light = Tone(face: color(0xF8EADD), glow: color(0xFFFFFF), shade: color(0xD9A885, 0.55), drop: color(0xA87555, 0.28))
let dark = Tone(face: color(0x33241D), glow: color(0xFFE2CC, 0.16), shade: color(0x000000, 0.45), drop: color(0x000000, 0.38))
let userLight = Tone(face: color(0x5A3D2E), glow: color(0xFFE3CC, 0.45), shade: color(0x2B170D, 0.55), drop: color(0x4A2E1F, 0.32))
let userDark = Tone(face: color(0x5F3D31), glow: color(0xFFE3CC, 0.32), shade: color(0x190A05, 0.55), drop: color(0x000000, 0.42))

// Everything is in points, y downwards. The picture is 80×70.
let size = CGSize(width: 80, height: 70)
enum Side { case down, left, right }

func context() -> CGContext {
    let c = CGContext(data: nil, width: Int(size.width * scale), height: Int(size.height * scale), bitsPerComponent: 8,
                      bytesPerRow: 0, space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    c.translateBy(x: 0, y: size.height * scale)
    c.scaleBy(x: scale, y: -scale)
    return c
}

/// Shadow offsets are given as in CSS (y downwards); Core Graphics wants pixels with y upwards.
func shadow(_ c: CGContext, _ x: CGFloat, _ y: CGFloat, _ blur: CGFloat, _ colour: CGColor) {
    c.setShadow(offset: CGSize(width: x * scale, height: -y * scale), blur: blur * scale, color: colour)
}

/// Only the drop shadow of a shape: the shape itself is drawn out of sight.
func dropShadow(_ path: CGPath, _ colour: CGColor) -> CGContext {
    let c = context()
    var away = CGAffineTransform(translationX: 1000, y: 0)
    shadow(c, -1000, 12, 22, colour)
    c.addPath(path.copy(using: &away)!)
    c.setFillColor(color(0x000000))
    c.fillPath()
    return c
}

func draw(_ side: Side, _ tone: Tone, to url: URL) {
    // Where the picture sits over the bubble: `bottom` is the bubble's bottom edge inside the picture.
    let bottom: CGFloat = side == .down ? 24 : 36
    let body: CGRect
    let tail = CGMutablePath()
    switch side {
    case .down: // tail starts 20 points in from the picture's left edge
        body = CGRect(x: -80, y: bottom - 90, width: 240, height: 90)
        let o = CGPoint(x: 20, y: bottom - 8)
        tail.move(to: o)
        tail.addCurve(to: CGPoint(x: o.x + 18, y: o.y + 26), control1: CGPoint(x: o.x + 10, y: o.y + 6), control2: CGPoint(x: o.x + 14, y: o.y + 18))
        tail.addCurve(to: CGPoint(x: o.x + 40, y: o.y), control1: CGPoint(x: o.x + 24, y: o.y + 24), control2: CGPoint(x: o.x + 34, y: o.y + 12))
    case .left, .right: // the bubble's side edge is 24 points in from the picture's outer edge
        body = CGRect(x: 24, y: bottom - 90, width: 200, height: 90)
        let o = CGPoint(x: 18, y: bottom - 32)
        tail.move(to: CGPoint(x: o.x + 34, y: o.y))
        tail.addCurve(to: CGPoint(x: o.x, y: o.y + 30), control1: CGPoint(x: o.x + 28, y: o.y + 14), control2: CGPoint(x: o.x + 16, y: o.y + 26))
        tail.addCurve(to: CGPoint(x: o.x + 48, y: o.y + 28), control1: CGPoint(x: o.x + 12, y: o.y + 38), control2: CGPoint(x: o.x + 34, y: o.y + 38))
    }
    tail.closeSubpath()
    let rounded = CGPath(roundedRect: body, cornerWidth: 30, cornerHeight: 30, transform: nil)
    var shape = rounded.union(tail)
    var bodyShape = rounded
    if side == .right {
        var mirror = CGAffineTransform(a: -1, b: 0, c: 0, d: 1, tx: size.width, ty: 0)
        shape = shape.copy(using: &mirror)!
        bodyShape = rounded.copy(using: &mirror)!
    }

    let face = context()
    face.addPath(shape)
    face.clip()
    face.setFillColor(tone.face)
    face.fill(CGRect(origin: .zero, size: size))
    for (x, y, blur, colour) in [(CGFloat(3), CGFloat(5), CGFloat(8), tone.glow), (-4, -8, 14, tone.shade)] {
        // Inner shadow: shadow cast inwards by everything outside the shape. The caster itself is kept far
        // away (like dropShadow), or its anti-aliased edge leaves a dark line around the tail.
        face.saveGState()
        shadow(face, x - 1000, y, blur, colour)
        var away = CGAffineTransform(translationX: 1000, y: 0)
        face.addRect(CGRect(x: 800, y: -200, width: 500, height: 500))
        face.addPath(shape.copy(using: &away)!)
        face.setFillColor(color(0x000000))
        face.fillPath(using: .evenOdd)
        face.restoreGState()
    }

    // The tail's own share of the drop shadow; the bubble already casts the rest.
    let whole = dropShadow(shape, tone.drop), alone = dropShadow(bodyShape, tone.drop)
    let out = context()
    let width = out.width, height = out.height, row = out.bytesPerRow
    let facePixels = face.data!.bindMemory(to: UInt8.self, capacity: row * height)
    let wholePixels = whole.data!.bindMemory(to: UInt8.self, capacity: row * height)
    let alonePixels = alone.data!.bindMemory(to: UInt8.self, capacity: row * height)
    let pixels = out.data!.bindMemory(to: UInt8.self, capacity: row * height)
    let drop = tone.drop.components!
    for py in 0..<height {
        for px in 0..<width {
            let i = py * row + px * 4
            let x = (CGFloat(px) + 0.5) / scale, y = (CGFloat(py) + 0.5) / scale
            // Fade into the body at the picture's edges that lie on the bubble.
            var fade: CGFloat = 1
            if y <= bottom {
                fade = min(1, y / 10)
                if side != .left { fade *= min(1, x / 8) }
                if side != .right { fade *= min(1, (size.width - x) / 8) }
            }
            let w = CGFloat(wholePixels[i + 3]) / 255, a = CGFloat(alonePixels[i + 3]) / 255
            let extra = y > bottom && a < 1 ? max(0, (w - a) / (1 - a)) : 0
            let covered = CGFloat(facePixels[i + 3]) / 255 * fade
            for channel in 0..<4 {
                let under = (channel < 3 ? drop[channel] : 1) * extra * 255
                let value = CGFloat(facePixels[i + channel]) * fade + under * (1 - covered)
                pixels[i + channel] = UInt8(max(0, min(255, value.rounded())))
            }
        }
    }
    let file = CGImageDestinationCreateWithURL(url as CFURL, "public.png" as CFString, 1, nil)!
    CGImageDestinationAddImage(file, out.makeImage()!, nil)
    CGImageDestinationFinalize(file)
}

let folder = URL(fileURLWithPath: CommandLine.arguments[1])
try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
let pictures: [(String, Side, Tone)] = [
    ("tail-down", .down, light), ("tail-down-dark", .down, dark),
    ("tail-left", .left, light), ("tail-left-dark", .left, dark),
    ("tail-right-user", .right, userLight), ("tail-right-user-dark", .right, userDark),
]
for (name, side, tone) in pictures { draw(side, tone, to: folder.appendingPathComponent("\(name).png")) }
