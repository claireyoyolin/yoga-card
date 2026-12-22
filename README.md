# 瑜伽點數卡

給瑜伽老師用的電子點數卡。多位老師用自己的帳號登入，共用同一份學生名單和堂數，手機、平板會即時同步，沒網路時也能先記，連上網後自動補上傳。

`firebase-config.js` 還沒填之前是「單機模式」，資料只存在那台裝置。

## 開通雲端存檔（只要做一次）

在 [Firebase 主控台](https://console.firebase.google.com/) 操作，用免費的 Spark 方案即可。主控台的選單名稱偶爾會調整，找意思相同的就好。

1. **建立專案**：按「建立專案」，名稱自取，Google Analytics 可以關掉。
2. **開啟登入**：Authentication → 開始使用 → 登入方式 → 啟用「電子郵件/密碼」。
3. **建立資料庫**：Firestore Database → 建立資料庫 → 位置選 `asia-east1`（台灣，之後不能改）→ 選「正式版模式」。
4. **設定權限**：Firestore Database → 規則，把內容全部換成 [`firestore.rules`](firestore.rules) 的內容，按「發布」。**這步沒做，資料不受保護，或是會連不上。**
5. **取得設定值**：專案設定 → 一般 → 你的應用程式 → 新增網頁應用程式（`</>`），把畫面上的 `firebaseConfig` 填進 `firebase-config.js`。這幾個值不是密碼，可以放在網頁裡。

## 新增一位老師

1. Authentication → 使用者 → 新增使用者，填 Email 和一組初始密碼。
2. 複製那位使用者的「使用者 UID」。
3. Firestore Database → 資料 → 建立集合 `teachers`（第二位起直接新增文件）：文件 ID 貼上 UID，新增欄位 `name`（類型 string），值填老師的稱呼，例如 `王老師`。

老師登入後可以按「忘記密碼」換成自己的密碼。要停用某位老師，把 `teachers` 裡那份文件刪掉，會立刻失效。

## 上線網址（Firebase Hosting）

1. Firebase 主控台 → Hosting → 開始使用，一路按下一步，畫面上的指令不用執行。
2. 專案設定 → 服務帳戶 → 產生新的私密金鑰，會下載一個 JSON 檔。
3. GitHub repo → Settings → Secrets and variables → Actions → New repository secret，名稱填 `FIREBASE_SERVICE_ACCOUNT`，內容貼上整個 JSON 檔的文字。**這個檔案等於總鑰匙，不要放進 repo 或傳給別人，貼完就刪掉。**
4. 之後 `main` 每次更新都會自動部署到 `https://專案ID.web.app`。第一次可到 Actions → 部署到 Firebase Hosting → Run workflow。

## 從舊網址搬資料

資料跟著網址走，所以要在**舊網址**按「備份・設定 → 存一份備份檔」，再到新網址登入後按「從備份檔還原」。還原會把雲端現有的資料整份換掉，請在老師們開始使用前做。

## 檔案

| 檔案 | 用途 |
|---|---|
| `index.html` | 畫面和操作 |
| `cloud.js` | 登入與雲端同步 |
| `firestore.rules` | 誰可以讀寫資料 |
| `sw.js`、`manifest.webmanifest` | 離線開啟、加到主畫面 |
| `vendor/` | Firebase 官方套件 13.5.1（Apache-2.0） |
