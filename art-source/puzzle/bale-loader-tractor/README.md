# 122 前装抱草拖拉机

四个机械组件：拖拉机底盘、驾驶室、前装载臂、抱草爪和圆草捆。全新绘制宝蓝色前装抱草拖拉机整车原画 `whole.png`，再采用纯品红幕布（`#FF00FF`）绘制 2×2 四部件独立零件图 `component-sheet.png`（完整补绘裸露驾驶室平台、双折弯液压前装载举升动臂及弧形抱草夹爪与金黄圆草捆），经品红色键抠图与草捆边缘去红处理导出四件无损透明 WebP；按 `baleLoadCab → baleLoadBase → baleLoadArm → baleLoadBale` 叠加，并通过 `baleLoadBase` 车罩局部前景多边形遮罩（仅在底盘与前装载臂均已装上时生效）实现远侧动臂支座在车罩后、近侧液压油缸与动臂在车罩前的真实跨骑前后层次。配音由 Qwen3-TTS-12Hz-1.7B-Base 与项目原参考音频 `voice-reference.wav` 生成 24 kHz 单声道 PCM WAV。
