import AVFoundation
import Foundation

enum SoundEffectKind {
    case pick
    case snap
    case celebrate
}

/// Native iPadOS audio controller:
/// - Plays bundled Chinese narration clips (.m4a preferred, .wav fallback) via AVAudioPlayer
/// - Configures AVAudioSession(.playback) so voice plays even when the iPad silent toggle is on
/// - Synthesizes crisp chime SFX (pick/snap/celebrate) into tiny in-memory PCM WAV buffers
final class AudioManager {
    static let shared = AudioManager()

    private var voicePlayer: AVAudioPlayer?
    private var sfxPlayers: [AVAudioPlayer] = []
    private let pickData: Data
    private let snapData: Data
    private let celebrateData: Data

    private init() {
        pickData = Self.synthesizePickWAV()
        snapData = Self.synthesizeSnapWAV()
        celebrateData = Self.synthesizeCelebrateWAV()
    }

    var isMuted: Bool {
        get { ProgressStore.shared.isMuted }
        set {
            ProgressStore.shared.isMuted = newValue
            if newValue { stopVoice() }
        }
    }

    func configureAudioSession() {
        let session = AVAudioSession.sharedInstance()
        do {
            try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
            try session.setActive(true)
        } catch {
            // Best-effort; playback still attempts on demand
        }
    }

    func stopVoice() {
        voicePlayer?.stop()
        voicePlayer = nil
    }

    func speak(clipId: String?, bundle: Bundle = .main) {
        stopVoice()
        guard !isMuted, let clipId = clipId, !clipId.isEmpty else { return }
        guard let url = resolveClipURL(clipId: clipId, bundle: bundle) else { return }
        do {
            let player = try AVAudioPlayer(contentsOf: url)
            player.prepareToPlay()
            player.play()
            voicePlayer = player
        } catch {
            voicePlayer = nil
        }
    }

    func playSFX(_ kind: SoundEffectKind) {
        guard !isMuted else { return }
        let data: Data
        switch kind {
        case .pick: data = pickData
        case .snap: data = snapData
        case .celebrate: data = celebrateData
        }
        // Prune finished players
        sfxPlayers.removeAll { !$0.isPlaying }
        do {
            let player = try AVAudioPlayer(data: data)
            player.prepareToPlay()
            player.play()
            sfxPlayers.append(player)
        } catch {}
    }

    private func resolveClipURL(clipId: String, bundle: Bundle) -> URL? {
        if let m4a = bundle.url(forResource: clipId, withExtension: "m4a", subdirectory: "puzzle/audio") {
            return m4a
        }
        if let wav = bundle.url(forResource: clipId, withExtension: "wav", subdirectory: "puzzle/audio") {
            return wav
        }
        return nil
    }

    // MARK: - Deterministic PCM WAV Synthesizer (matching sfx.mjs tones)

    private enum WaveShape {
        case sine
        case triangle
    }

    private struct ToneSpec {
        let startSec: Double
        let durationSec: Double
        let startFreq: Double
        let endFreq: Double
        let gain: Double
        let shape: WaveShape
    }

    private static func synthesizePickWAV() -> Data {
        renderWAV(duration: 0.08, tones: [
            ToneSpec(startSec: 0.0, durationSec: 0.055, startFreq: 460, endFreq: 640, gain: 0.16, shape: .triangle),
        ])
    }

    private static func synthesizeSnapWAV() -> Data {
        renderWAV(duration: 0.21, tones: [
            ToneSpec(startSec: 0.0, durationSec: 0.08, startFreq: 523.25, endFreq: 659.25, gain: 0.19, shape: .triangle),
            ToneSpec(startSec: 0.045, durationSec: 0.13, startFreq: 880.0, endFreq: 987.77, gain: 0.16, shape: .sine),
        ])
    }

    private static func synthesizeCelebrateWAV() -> Data {
        let freqs = [523.25, 659.25, 783.99, 1046.5]
        let tones = freqs.enumerated().map { idx, freq in
            ToneSpec(
                startSec: Double(idx) * 0.075,
                durationSec: 0.22,
                startFreq: freq,
                endFreq: freq,
                gain: 0.18,
                shape: .triangle
            )
        }
        return renderWAV(duration: 0.50, tones: tones)
    }

    private static func renderWAV(duration: Double, tones: [ToneSpec], sampleRate: Int = 24000) -> Data {
        let frameCount = max(1, Int(ceil(duration * Double(sampleRate))))
        var mix = [Double](repeating: 0.0, count: frameCount)

        for tone in tones {
            let startIdx = max(0, Int(tone.startSec * Double(sampleRate)))
            let length = max(1, Int(tone.durationSec * Double(sampleRate)))
            let endIdx = min(frameCount, startIdx + length)
            var phase = 0.0
            let attackSec = 0.012

            for i in startIdx..<endIdx {
                let localT = Double(i - startIdx) / Double(sampleRate)
                let progress = min(1.0, localT / max(0.001, tone.durationSec))
                let freq = tone.startFreq * pow(tone.endFreq / tone.startFreq, progress)
                phase += 2.0 * Double.pi * freq / Double(sampleRate)

                let sample: Double
                switch tone.shape {
                case .sine:
                    sample = sin(phase)
                case .triangle:
                    let norm = (phase / (2.0 * Double.pi)).truncatingRemainder(dividingBy: 1.0)
                    sample = 1.0 - 4.0 * abs(norm - 0.5)
                }

                let env: Double
                if localT < attackSec {
                    env = localT / attackSec
                } else {
                    let decayProgress = (localT - attackSec) / max(0.001, tone.durationSec - attackSec)
                    env = pow(0.001, decayProgress)
                }
                mix[i] += sample * tone.gain * env
            }
        }

        // Encode 16-bit mono PCM WAV header + payload
        let dataBytes = frameCount * 2
        var data = Data(capacity: 44 + dataBytes)
        func appendLE<T: FixedWidthInteger>(_ value: T) {
            var v = value.littleEndian
            withUnsafeBytes(of: &v) { data.append(contentsOf: $0) }
        }

        data.append(contentsOf: [0x52, 0x49, 0x46, 0x46]) // "RIFF"
        appendLE(UInt32(36 + dataBytes))
        data.append(contentsOf: [0x57, 0x41, 0x56, 0x45]) // "WAVE"
        data.append(contentsOf: [0x66, 0x6D, 0x74, 0x20]) // "fmt "
        appendLE(UInt32(16))                              // PCM chunk size
        appendLE(UInt16(1))                               // PCM format
        appendLE(UInt16(1))                               // mono
        appendLE(UInt32(sampleRate))
        appendLE(UInt32(sampleRate * 2))                  // byte rate
        appendLE(UInt16(2))                               // block align
        appendLE(UInt16(16))                              // bits per sample
        data.append(contentsOf: [0x64, 0x61, 0x74, 0x61]) // "data"
        appendLE(UInt32(dataBytes))

        for sample in mix {
            let clamped = max(-1.0, min(1.0, sample))
            let intVal = Int16(clamped * 32767.0)
            appendLE(intVal)
        }
        return data
    }
}
