# liliz-stats ratings

每 6 小時由 GitHub Actions（`.github/workflows/liliz-ratings.yml`）抓 Apple App Store 各國的公開評分與最新評論，寫進 `ratings.json`。
LILIZ 數據中心（stats.lilizlab.com）每小時讀這個檔案。內容全是 App Store 上本來就公開的資料。

## 關鍵字排名（成長診斷）

每天台灣時間 05:23 由 `.github/workflows/liliz-ranks.yml` 跑 `fetch-ranks.mjs`：依 `keywords.json`（每個 App、每個商店要追的關鍵字）查 Apple 公開搜尋 API 前 200 名，寫進：
- `ranks.json`：最新一次的名次 `p`（null＝前 200 名外）、結果數 `n`、競爭度 `m`（前 10 名評分數的中位數）、第 1 名 App
- `ranks-history.json`：每個「App|商店|關鍵字」每天的名次（0＝前 200 名外），保留 180 天

改 `keywords.json` 推上 main 會自動重跑一次。這個 API 的排序接近但不完全等於 App Store 搜尋，適合看趨勢。
