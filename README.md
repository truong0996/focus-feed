# FB Cleaner – AD Blocker for Facebook

Extension Chrome (Manifest V3) dọn dẹp Facebook, lấy cảm hứng từ "ESUIT | AD Blocker for Facebook™" (đã bị gỡ khỏi Chrome Web Store).

## Tính năng

| Tuỳ chọn | Mặc định |
|---|---|
| Quảng cáo (Sponsored) trên feed | bật |
| Quảng cáo cột phải | bật |
| Reels & video ngắn trên feed | bật |
| Bài gợi ý (trang chưa theo dõi, nhóm chưa tham gia, "Suggested for you") | bật |
| Những người bạn có thể biết (PYMK) | bật |
| Nhóm gợi ý | bật |
| Stories | tắt |
| Nhắc sinh nhật | tắt |
| Quảng cáo Marketplace | bật |
| Ẩn hẳn Marketplace (tab & menu) | bật |
| Clean mode (ẩn hẳn, không hiện dòng "đã ẩn…") | bật |

Popup có công tắc tổng, thống kê số mục đã ẩn, và mọi thay đổi áp dụng ngay, không cần tải lại trang.

## Cài đặt

1. Mở `chrome://extensions`
2. Bật **Developer mode** (góc trên bên phải)
3. Bấm **Load unpacked** và chọn thư mục này
4. Tải lại tab Facebook

> Nếu đang cài ESUIT thì nên tắt nó đi để hai extension không cùng can thiệp vào một chỗ.

## Cách hoạt động

Facebook đăng ký mọi module JS qua hàm toàn cục `__d(name, deps, factory)`.
`src/page.js` chạy ở MAIN world tại `document_start`, cài setter cho `window.__d`
trước khi script nào của Facebook chạy, rồi bọc factory của một số React component đã biết:

- `CometFeedUnitErrorBoundary.react` – mỗi mục trên feed. Gate đọc dữ liệu từ Relay store
  (`CometRelayEnvironment`) để phân loại:
  - quảng cáo: `sponsored_data` khác null
  - Reels: `ShowcaseFeedUnit` / `showcase_story_type = SHOWCASE_SHORT_VIDEO`
  - PYMK: `PaginatedPeopleYouMayKnowFeedUnit`
  - bài gợi ý (chỉ ở trang chủ): tác giả là trang có `subscribe_status = CAN_SUBSCRIBE`,
    bài trong nhóm có `viewer_forum_join_state = CAN_JOIN`, hoặc có `story_header`
  - Mục bị ẩn vẫn được mount nhưng vô hình, để cơ chế phân trang của feed không bị kẹt.
- `CometAdsSideFeedUnit.react`, `CometHomeRightRailUnit.react` – quảng cáo cột phải
- `StoriesTrayRectangularRoot.react` – khay Stories
- `CometMarketplaceAdCard.react`, `CometMarketplaceAdUpsellCard.react` – quảng cáo Marketplace
- `FriendingCometFeedPYMKHScroll.react`, `CometReelsFeedUnitStrategy.react`, …

`src/bridge.js` (isolated world) chuyển cài đặt từ `chrome.storage.sync` vào trang và gom bộ đếm.

Debug: thêm `?fbc_debug=1` vào URL Facebook để xem log trong console.

Facebook đổi tên module thường xuyên. Nếu một tính năng ngừng hoạt động, mở console với
`?fbc_debug=1` và kiểm tra dòng `patched …`, rồi tìm tên module mới bằng
`Object.keys(require('__debug').modulesMap)`.
