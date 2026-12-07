// A small ray marcher that renders the clock character to a transparent PNG.
import Foundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers
import simd

typealias V = SIMD3<Float>
typealias V2 = SIMD2<Float>

func lin(_ hex: UInt32) -> V {
    let c = V(Float((hex >> 16) & 255), Float((hex >> 8) & 255), Float(hex & 255)) / 255
    return V(pow(c.x, 2.2), pow(c.y, 2.2), pow(c.z, 2.2))
}
func clamp01(_ x: Float) -> Float { min(max(x, 0), 1) }
func smooth(_ a: Float, _ b: Float, _ x: Float) -> Float { let t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t) }
func mix3(_ a: V, _ b: V, _ t: Float) -> V { a + (b - a) * t }
func smin(_ a: Float, _ b: Float, _ k: Float) -> Float { let h = clamp01(0.5 + 0.5 * (b - a) / k); return b + (a - b) * h - k * h * (1 - h) }

func ellipsoid(_ p: V, _ r: V) -> Float { let k0 = simd_length(p / r); let k1 = simd_length(p / (r * r)); return k0 * (k0 - 1) / max(k1, 1e-6) }
func roundBox(_ p: V, _ b: V, _ r: Float) -> Float {
    let q = simd_abs(p) - b + V(repeating: r)
    return simd_length(simd_max(q, V(repeating: 0))) + min(max(q.x, max(q.y, q.z)), 0) - r
}
func capsule(_ p: V, _ a: V, _ b: V, _ r: Float) -> Float {
    let pa = p - a, ba = b - a; let h = clamp01(simd_dot(pa, ba) / simd_dot(ba, ba)); return simd_length(pa - ba * h) - r
}
// disc whose axis is x, with rounded edges
func discX(_ p: V, _ radius: Float, _ half: Float, _ round: Float) -> Float {
    let d = V2(simd_length(V2(p.y, p.z)) - radius + round, abs(p.x) - half + round)
    return min(max(d.x, d.y), 0) + simd_length(simd_max(d, V2(0, 0))) - round
}

// head: a soft pebble shape, a little wider at the bottom
func head(_ p: V) -> Float {
    var q = p
    q.x /= 1 - 0.045 * min(max(p.y, -0.8), 0.8)
    return smin(roundBox(q, V(1.10, 0.84, 0.76), 0.70), ellipsoid(q, V(1.16, 0.88, 0.80)), 0.2) * 0.93
}
// outline of the face screen on the front of the head
func screen2D(_ p: V) -> Float {
    let x = abs(p.x) / 0.90, y = abs(p.y + 0.04) / 0.62
    let k = pow(pow(x, 3.2) + pow(y, 3.2), 1 / 3.2)
    return (k - 1) * 0.66
}

// pose, changed between frames (all zero = the still picture)
var talking = false
var mouthOpen: Float = 0     // 0 closed smile ... 1 wide open
var blink: Float = 0         // 0 open eyes ... 1 shut
var wiggle: Float = 0        // bell swing, radians
var keySpin: Float = 0       // wind-up key turn, radians
var headTilt: Float = 0      // radians
var bob: Float = 0           // head lift, in picture units

struct Hit { var d: Float; var m: Int }
func add(_ h: inout Hit, _ d: Float, _ m: Int) { if d < h.d { h = Hit(d: d, m: m) } }

func scene(_ p: V) -> Hit {
    let hd = head(p)
    var h = Hit(d: hd, m: 1)
    if p.z > 0 { add(&h, simd_length(V2(screen2D(p), hd)) - 0.05, 2) }   // raised bezel

    let s = V(abs(p.x), p.y, p.z)   // mirrored for the pairs
    // eyes: big glossy beads
    add(&h, ellipsoid(s - V(0.375, -0.015, 0.725), V(0.208, 0.250 * max(0.11, 1 - blink), 0.118)), 3)
    // ears
    add(&h, discX(s - V(1.17, -0.06, 0), 0.30, 0.12, 0.09), 4)
    add(&h, discX(s - V(1.31, -0.06, 0), 0.19, 0.09, 0.08), 5)
    // alarm bells, tipped outwards
    let c = V(0.70, 0.96, 0.0)
    var q = s - c
    let a: Float = 0.58 + wiggle
    q = V(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a), q.z)
    let dome = max(simd_length(q) - 0.285, -q.y)
    let rim = roundBox(V(simd_length(V2(q.x, q.z)), q.y, 0), V(0.315, 0.045, 1), 0.04)
    add(&h, min(dome, rim), 5)
    add(&h, simd_length(q - V(0, 0.32, 0)) - 0.085, 5)
    add(&h, capsule(q, V(0, 0, 0), V(0, -0.34, 0), 0.055), 4)
    // wind-up key
    add(&h, capsule(p, V(0, 0.74, 0), V(0, 1.08, 0), 0.07), 4)
    func loop(_ cx: Float) -> Float {
        let ck: Float = cosf(keySpin), sk: Float = sinf(keySpin)
        let px: Float = p.x * ck - p.z * sk
        let pz: Float = p.x * sk + p.z * ck
        let l = V(px - cx, p.y - 1.23, pz)
        return simd_length(V2(simd_length(V2(l.x, l.y)) - 0.135, l.z * 1.25)) - 0.077
    }
    add(&h, smin(loop(-0.17), loop(0.17), 0.06), 5)
    return h
}

func normal(_ p: V) -> V {
    let e: Float = 0.0015
    let k1 = V(1, -1, -1), k2 = V(-1, -1, 1), k3 = V(-1, 1, -1), k4 = V(1, 1, 1)
    var n = k1 * scene(p + k1 * e).d
    n += k2 * scene(p + k2 * e).d
    n += k3 * scene(p + k3 * e).d
    n += k4 * scene(p + k4 * e).d
    return simd_normalize(n)
}
func softShadow(_ ro: V, _ rd: V) -> Float {
    var res: Float = 1, t: Float = 0.03
    for _ in 0..<48 {
        let d = scene(ro + rd * t).d
        res = min(res, 7 * d / t)
        t += min(max(d, 0.015), 0.2)
        if res < 0.002 || t > 3 { break }
    }
    return clamp01(res)
}
func occlusion(_ p: V, _ n: V) -> Float {
    var occ: Float = 0, w: Float = 1
    for i in 1...5 { let r = 0.035 * Float(i); occ += (r - scene(p + n * r).d) * w; w *= 0.7 }
    return clamp01(1 - 2.2 * occ)
}

// paint on the surface: face screen, cheeks, mouth, eye sparkles
func albedo(_ p: V, _ m: Int) -> (color: V, gloss: Float, spec: Float, glow: Float) {
    switch m {
    case 1:
        var col = lin(0xF3BC8C), glow: Float = 0
        if p.z > 0.2 && screen2D(p) < 0 {
            col = lin(0xFFF3E4); glow = 0.07
            let cheek = simd_length((V2(abs(p.x), p.y) - V2(0.64, -0.275)) / V2(0.17, 0.105))
            col = mix3(col, lin(0xFF8880), (1 - smooth(0.35, 1.15, cheek)) * 0.92)
            let mc = V2(p.x, p.y + 0.245)
            let depth: Float = talking ? 0.035 + 0.135 * mouthOpen : 0.135
            if talking && mouthOpen < 0.08 {
                // closed: a little smile line
                if abs(simd_length(mc - V2(0, 0.095)) - 0.125) < 0.015 && mc.y < 0.014 { col = lin(0x5A2A22); glow = 0 }
            } else {
                let mouth = max(simd_length(mc / V2(0.125, depth)) - 1, mc.y * 12)
                if mouth < 0 {
                    col = lin(0x5A2A22); glow = 0
                    if depth > 0.075 && simd_length((mc - V2(0, -depth * 0.93)) / V2(0.085, depth * 0.46)) < 1 { col = lin(0xFF8C8C) }
                }
                let lip = capsule(V(mc.x, mc.y, 0), V(-0.123, 0, 0), V(0.123, 0, 0), 0.013)
                if lip < 0 { col = lin(0x5A2A22); glow = 0 }
            }
        }
        return (col, 28, 0.22, glow)
    case 2: return (lin(0xE9A877), 32, 0.30, 0)
    case 3:
        let e = V2(abs(p.x) - 0.375, p.y + 0.015)
        let side: Float = p.x < 0 ? -1 : 1
        let local = V2(e.x * side, e.y)   // sparkle sits on the same side of both eyes
        if blink < 0.35 && simd_length(local - V2(0.034, 0.082)) < 0.070 { return (V(1, 1, 1), 10, 0, 0.75) }
        if blink < 0.35 && simd_length(local - V2(-0.044, -0.092)) < 0.032 { return (V(1, 1, 1), 10, 0, 0.6) }
        return (mix3(lin(0x2A160F), lin(0x7A4530), smooth(0.0, -0.2, local.y) * 0.8), 120, 0.5, 0)
    case 4: return (lin(0xCF8C62), 30, 0.25, 0)
    default: return (lin(0xFFC341), 60, 0.75, 0.03)
    }
}

var size = 1024
var ss = 3
let yaw: Float = 0, pitch: Float = 0.03     // face the viewer
let rot = simd_float3x3(rows: [V(cos(yaw), 0, -sin(yaw)), V(0, 1, 0), V(sin(yaw), 0, cos(yaw))])
    * simd_float3x3(rows: [V(1, 0, 0), V(0, cos(pitch), sin(pitch)), V(0, -sin(pitch), cos(pitch))])
let target = V(0, 0.30, 0)
let eyeDist: Float = 9
let viewHalf: Float = 1.68     // half the width of the picture at the character
let ro = rot * V(0, 0, eyeDist) + target
let keyL = simd_normalize(rot * V(-0.55, 0.75, 0.75))
let fillL = simd_normalize(rot * V(0.85, 0.05, 0.55))
let backL = simd_normalize(rot * V(0.35, 0.55, -0.75))

func shade(_ px: Float, _ py: Float) -> SIMD4<Float> {
    let u0 = (px / Float(size)) * 2 - 1
    let v0 = 1 - (py / Float(size)) * 2 - bob
    let cr: Float = cosf(headTilt), sr: Float = sinf(headTilt)
    let u: Float = u0 * cr - v0 * sr
    let v: Float = u0 * sr + v0 * cr
    let rd = simd_normalize(rot * simd_normalize(V(u * viewHalf, v * viewHalf, -eyeDist)))
    // skip rays that miss the bounding sphere
    let oc = ro - target
    let b = simd_dot(oc, rd), cc = simd_dot(oc, oc) - 4.4
    let disc = b * b - cc
    if disc < 0 { return SIMD4(0, 0, 0, 0) }
    var t = max(-b - sqrt(disc), 0)
    let tmax = -b + sqrt(disc)
    var hit = false, mat = 0
    for _ in 0..<220 {
        let h = scene(ro + rd * t)
        if h.d < 0.0007 { hit = true; mat = h.m; break }
        t += h.d * 0.85
        if t > tmax { break }
    }
    if !hit { return SIMD4(0, 0, 0, 0) }
    let p = ro + rd * t
    let n = normal(p)
    let a = albedo(p, mat)
    let ao = occlusion(p, n)
    let sh = softShadow(p + n * 0.004, keyL)
    // wrapped diffuse gives the soft vinyl-toy look
    let kd = clamp01((simd_dot(n, keyL) + 0.35) / 1.35) * (0.42 + 0.58 * sh)
    let fd = clamp01((simd_dot(n, fillL) + 0.5) / 1.5)
    let sky = 0.5 + 0.5 * n.y
    var light = lin(0xFFF2E2) * (kd * 0.86)
    light += lin(0xF4D9D6) * (fd * 0.28)
    light += mix3(lin(0xC9906F), lin(0xFFF6EE), sky) * (0.34 * ao)
    var col = a.color * light
    col += a.color * a.glow
    let hv = simd_normalize(keyL - rd)
    let lobe: Float = powf(clamp01(simd_dot(n, hv)), a.gloss)
    let lit: Float = 0.3 + 0.7 * sh
    col += V(repeating: lobe * a.spec * lit)
    let fres = pow(1 - clamp01(simd_dot(n, -rd)), 3)
    col += lin(0xFFD9C2) * (fres * clamp01(simd_dot(n, backL) + 0.4) * 0.55 * ao)
    if mat == 3 { col += V(repeating: pow(clamp01(simd_dot(n, simd_normalize(fillL - rd))), 90) * 0.35) }
    col *= 0.55 + 0.45 * ao
    // gentle roll-off so highlights don't clip
    func roll(_ x: Float) -> Float { x < 0.8 ? x : 0.8 + 0.2 * (1 - exp(-(x - 0.8) / 0.2)) }
    col = V(roll(col.x), roll(col.y), roll(col.z))
    return SIMD4(pow(col.x, 1 / 2.2), pow(col.y, 1 / 2.2), pow(col.z, 1 / 2.2), 1)
}

func render(_ background: V?) -> CGImage {
    var pixels = [UInt8](repeating: 0, count: size * size * 4)
    pixels.withUnsafeMutableBufferPointer { buf in
        let out = buf.baseAddress!
        DispatchQueue.concurrentPerform(iterations: size) { y in
            for x in 0..<size {
                var sum = SIMD4<Float>(0, 0, 0, 0)
                for j in 0..<ss { for i in 0..<ss {
                    sum += shade(Float(x) + (Float(i) + 0.5) / Float(ss), Float(y) + (Float(j) + 0.5) / Float(ss))
                } }
                sum /= Float(ss * ss)     // premultiplied, because misses are all zero
                if let bg = background {
                    let left = 1 - sum.w
                    sum = SIMD4(sum.x + bg.x * left, sum.y + bg.y * left, sum.z + bg.z * left, 1)
                }
                let o = (y * size + x) * 4
                for k in 0..<4 { out[o + k] = UInt8(clamp01(sum[k]) * 255 + 0.5) }
            }
        }
    }
    let provider = CGDataProvider(data: Data(pixels) as CFData)!
    return CGImage(width: size, height: size, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: size * 4,
        space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue),
        provider: provider, decode: nil, shouldInterpolate: false, intent: .defaultIntent)!
}

func save(_ frames: [CGImage], _ path: String, _ type: UTType, delay: Double) {
    let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: path) as CFURL, type.identifier as CFString, frames.count, nil)!
    var frameProps: [CFString: Any] = [:]
    if frames.count > 1 {
        let gif = type == .gif
        let dict = gif ? kCGImagePropertyGIFDictionary : kCGImagePropertyPNGDictionary
        let loop = gif ? kCGImagePropertyGIFLoopCount : kCGImagePropertyAPNGLoopCount
        let wait = gif ? kCGImagePropertyGIFDelayTime : kCGImagePropertyAPNGDelayTime
        CGImageDestinationSetProperties(dest, [dict: [loop: 0]] as CFDictionary)
        frameProps = [dict: [wait: delay]]
    }
    for f in frames { CGImageDestinationAddImage(dest, f, frameProps as CFDictionary) }
    CGImageDestinationFinalize(dest)
    print("written", path)
}

// usage: render3d still <png>   |   render3d frames <folder>   |   render3d talk <folder>
if CommandLine.arguments[1] == "still" {
    save([render(nil)], CommandLine.arguments[2], .png, delay: 0)
} else if CommandLine.arguments[1] == "frames" {
    // single transparent poses, for Figma and the app
    talking = true
    for (name, open, shut) in [("closed", Float(0), Float(0)), ("half", 0.35, 0), ("open", 1, 0), ("blink", 0, 1)] {
        mouthOpen = open; blink = shut
        save([render(nil)], CommandLine.arguments[2] + "/chronos-" + name + ".png", .png, delay: 0)
    }
} else {
    let folder = CommandLine.arguments[2]
    size = 560; ss = 2; talking = true
    // mouth shapes like a few spoken syllables, a pause, then a blink
    let mouth: [Float] = [0, 0.35, 0.8, 1, 0.55, 0.15, 0.5, 0.9, 0.65, 0.2, 0, 0.45, 1, 0.75, 0.35, 0.1, 0.6, 0.85, 0.5, 0.9,
                          0.7, 0.25, 0, 0.4, 0.75, 0.45, 0.15, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    var clear: [CGImage] = [], onCream: [CGImage] = []
    let cream = V(0xF5, 0xEA, 0xE2) / 255
    for i in 0..<mouth.count {
        let t = Float(i) / Float(mouth.count)
        mouthOpen = mouth[i]
        blink = i == 29 || i == 31 ? 0.6 : (i == 30 ? 1 : 0)
        headTilt = 0.04 * sinf(2 * Float.pi * t)
        bob = 0.018 * mouth[i]
        wiggle = 0.09 * mouth[i] * (i % 2 == 0 ? 1 : -1)
        keySpin = .pi * t
        clear.append(render(nil))
        onCream.append(render(cream))
    }
    save(clear, folder + "/chronos-talking.png", .png, delay: 0.085)
    save(onCream, folder + "/chronos-talking.gif", .gif, delay: 0.085)
    // a few frames side by side, for checking
    let picks = [0, 3, 8, 14, 22, 30]
    let ctx = CGContext(data: nil, width: size * 3, height: size * 2, bitsPerComponent: 8, bytesPerRow: 0,
        space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    for (n, i) in picks.enumerated() {
        ctx.draw(onCream[i], in: CGRect(x: (n % 3) * size, y: (1 - n / 3) * size, width: size, height: size))
    }
    save([ctx.makeImage()!], folder + "/frames-check.png", .png, delay: 0)
}
