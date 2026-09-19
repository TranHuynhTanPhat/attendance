/**
 * Mất mạng ở tầng HTTP. Trình duyệt báo `status 0`; nhưng khi service worker (ngsw) đang chạy, request không thuộc
 * nhóm cache nào bị nó chuyển tiếp và — nếu mạng đứt — nó trả về 504 "Gateway Timeout" giả thay vì lỗi mạng.
 * Cả hai đều nghĩa là "không tới được máy chủ", nên đều được phép dùng bản đã tải về máy.
 */
export const isNetworkDown = (status: number): boolean => status === 0 || status === 504;
