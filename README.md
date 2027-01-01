# 小小工程队 · 工程车拼图

打开首页即可按分类或全部图鉴选车（共 139 辆）。将零件拖到对应轮廓，或先点零件再点亮起的加号即可完成拼装；完成后可以重新拼装、切换上一辆/下一辆，或返回车库换车。每辆车独立保存拼装进度与用时，整车及每个零件均配发统一项目音色的 24 kHz 本地中文配音 WAV。

## 常用命令

```sh
# 校验全部 139 辆车配置与音频、生成 vehicles.json 并同步缓存版本号
npm run build

# 启动本地静态服务器（支持 iPad Safari 音频 Range 请求）
npm run serve

# 运行全量数据契约与运行时引擎测试
npm test
```

启动服务后，电脑浏览器打开 http://localhost:8021/ ；同一局域网内的 iPad 可在 Safari 打开电脑的局域网 IP 和端口 8021。（若在 Python 环境下也可运行 `python scripts/build-puzzle-catalog.py` 与 `python scripts/serve-puzzle.py 8021 --bind 0.0.0.0`。）

## 项目结构

- `dist/index.html`、`dist/sw.js`、`dist/game.webmanifest`：应用入口与离线缓存（支持 WAV 音频 Range 离线切片）。
- `dist/puzzle/game.mjs` 与 `dist/puzzle/modules/`：模块化前端运行时（`config`、`voice`、`sfx`、`storage`、`layers`、`hit-test`、`garage`、`workshop`）。
- `dist/puzzle/<id>/model.json`：每辆车的统一结构、零件坐标、分组与图层规则清单。
- `dist/puzzle/audio/`：项目统一音色生成的 24 kHz 单声道 PCM 语音 WAV。
- `scripts/`：`catalog-order.json`（发布编号顺序）、`voice-lines.json`（配音文案）、`app-version.txt`（统一缓存版本）、目录构建与本地服务脚本。
- `tests/`：全量车型契约校验与拼装引擎单元测试。
- `archive/` 与 `art-source/`：历史版本原型、旧测试和原画制作素材归档。
