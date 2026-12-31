from pathlib import Path
import os, hashlib, json, argparse, time
import numpy as np
import torch
import soundfile as sf
from qwen_tts import Qwen3TTSModel

root = Path(os.environ["LOCALAPPDATA"]) / "LittleBuilders"
reference = Path(__file__).resolve().parent / "voices/voice-reference.wav"
assert hashlib.sha256(reference.read_bytes()).hexdigest() == "9e14374bb1685642918516908e266befa688c57ce92722ea69fabde78e4c8b84"

parser = argparse.ArgumentParser()
parser.add_argument("--out", type=Path, default=Path(__file__).resolve().parent / "voices")
parser.add_argument("--lines", type=Path)
parser.add_argument("--cpu", action="store_true", help="Force CPU inference even when CUDA is available")
parser.add_argument("--batch", type=int, default=0, help="Override batch size (0 = auto)")
args = parser.parse_args()

out = args.out
out.mkdir(exist_ok=True)
lines = json.loads((args.lines or out / "lines.json").read_text(encoding="utf-8-sig"))
keys = [k for k in lines if not (out / (k + ".wav")).exists()]
if not keys:
    print("All voice lines already exist; nothing to generate.", flush=True)
    raise SystemExit(0)

use_cuda = torch.cuda.is_available() and not args.cpu
torch.set_num_threads(8)
torch.manual_seed(171)
if use_cuda:
    torch.cuda.manual_seed_all(171)
    device_map = "cuda:0"
    dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
    vram_gb = torch.cuda.get_device_properties(0).total_memory / (1024 ** 3)
    batch_size = args.batch or (2 if vram_gb <= 8.5 else 3)
    print(f"Using GPU: {torch.cuda.get_device_name(0)} ({vram_gb:.1f} GB, {dtype}, batch={batch_size})", flush=True)
else:
    device_map = "cpu"
    dtype = torch.float32
    batch_size = args.batch or 3
    print(f"Using CPU (float32, batch={batch_size})", flush=True)

t0 = time.perf_counter()
model = Qwen3TTSModel.from_pretrained(
    str(root / "models/Qwen3-TTS-12Hz-1.7B-Base"),
    device_map=device_map,
    dtype=dtype,
    attn_implementation="sdpa",
)
prompt = model.create_voice_clone_prompt(
    ref_audio=str(reference),
    ref_text="看，斗齿扎进土里了。铲斗一收，泥土就兜起来啦。",
    x_vector_only_mode=False,
)
print(f"Model & voice prompt loaded in {time.perf_counter() - t0:.1f}s", flush=True)

t_gen = time.perf_counter()
with torch.inference_mode():
    for start in range(0, len(keys), batch_size):
        batch = keys[start : start + batch_size]
        print("Generating", batch, flush=True)
        waves, sr = model.generate_voice_clone(
            text=[lines[k] for k in batch],
            language="Chinese",
            voice_clone_prompt=prompt,
            max_new_tokens=360,
        )
        for k, y in zip(batch, waves):
            y = np.asarray(y, dtype=np.float32)
            assert sr == 24000 and np.isfinite(y).all() and 0.9 < len(y) / sr < 27
            energy = np.sqrt(np.mean(y[: len(y) // 240 * 240].reshape(-1, 240) ** 2, axis=1))
            active = np.flatnonzero(energy > 0.007)
            assert len(active) > 45
            y = y[max(0, int(active[0]) * 240 - 1920) : min(len(y), int(active[-1]) * 240 + 4560)]
            y *= 0.84 / np.max(np.abs(y))
            sf.write(out / (k + ".wav"), y, sr, subtype="PCM_16")
        if use_cuda:
            torch.cuda.empty_cache()

print(f"Generated {len(keys)} clip(s) in {time.perf_counter() - t_gen:.1f}s (total {time.perf_counter() - t0:.1f}s)", flush=True)
