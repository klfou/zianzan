# 120 玉米联合收割机

四个机械组件：收割车身、驾驶室、玉米割台、卸粮筒。沿用已有整车原画 `whole.png`（去除左下角装饰玉米秆），采用纯品红幕布（`#FF00FF`）绘制 2×2 四部件独立零件图 `component-sheet.png`（完整补绘裸露驾驶室平台、倾斜过桥通道、驾驶室底框与卸粮筒左端弯头法兰），经品红色键抠图导出四件无损透明 WebP；按 `cornHarvBody → cornHarvCab → cornHarvHeader → cornHarvAuger` 的真实前后层次叠加，三件前装部件互不重叠，正反拼装顺序下均无遮挡冲突。配音由 Qwen3-TTS-12Hz-1.7B-Base 与项目原参考音频 `voice-reference.wav` 生成 24 kHz 单声道 PCM WAV。
