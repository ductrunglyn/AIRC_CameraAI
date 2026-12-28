export enum Permissions {
    // Permission Resources
    LIST_ALL_PERMISSIONS = "permission.list_all",
    GET_PERMISSION = "permission.get",
    ADD_PERMISSION = "permission.add",
    EDIT_PERMISSION = "permission.edit",
    EDIT_MANY_PERMISSIONS = "permission.edit_many",
    CHANGE_STATUS_PERMISSION = "permission.change_status",
    DELETE_PERMISSION = "permission.delete",
    DELETE_MANY_PERMISSIONS = "permission.delete_many",

    // Role Resources
    LIST_ALL_ROLES = "role.list_all",
    GET_ROLE = "role.get",
    ADD_ROLE = "role.add",
    EDIT_ROLE = "role.edit",
    EDIT_MANY_ROLES = "role.edit_many",
    CHANGE_STATUS_ROLE = "role.change_status",
    DELETE_ROLE = "role.delete",
    DELETE_MANY_ROLES = "role.delete_many",

    // User Resources
    LIST_ALL_USERS = "user.list_all",
    GET_USER = "user.get",
    ADD_USER = "user.add",
    EDIT_USER = "user.edit",
    EDIT_MANY_USERS = "user.edit_many",
    CHANGE_STATUS_USER = "user.change_status",

    // Access History Resources
    LIST_ALL_ACCESS_HISTORY = "access_history.list_all",

    // Báo cáo qua email: gửi tay mail báo cáo xuất hiện (trang "Báo cáo qua email")
    SEND_DAILY_REPORT = "report.send",

    // Vai trò "Người xem" (11/12/2026): xem Tổng quan, camera, video, lượt xuất
    // hiện — chỉ đọc. Xem middleware/chinh-sach-truy-cap.middleware.ts ở backend.
    MONITOR_VIEW = "monitor.view",

    // Device Resources
    LIST_ALL_DEVICES = "device.list_all",
    GET_DEVICE = "device.get",
    TEST_DEVICE_CONNECTION = "device.test_connection",
    ADD_DEVICE = "device.add",
    EDIT_DEVICE = "device.edit",
    CONNECT_DEVICE = "device.connect",
    DISCONNECT_DEVICE = "device.disconnect",
    DELETE_DEVICE = "device.delete",

    // Device Test Index Resources
    LIST_ALL_DEVICE_TEST_INDICES = "device_test_index.list_all",
    GET_DEVICE_TEST_INDEX = "device_test_index.get",
    ADD_DEVICE_TEST_INDEX = "device_test_index.add",

    // Workstation Resources
    LIST_ALL_WORKSTATIONS = "workstation.list_all",
    GET_WORKSTATION = "workstation.get",
    ADD_WORKSTATION = "workstation.add",
    EDIT_WORKSTATION = "workstation.edit",
    DELETE_WORKSTATION = "workstation.delete",

    // Sample Type Resources
    LIST_ALL_SAMPLE_TYPES = "sample_type.list_all",
    GET_SAMPLE_TYPE = "sample_type.get",

    // Test Index Resources
    LIST_ALL_TEST_INDICES = "test_index.list_all",
    GET_TEST_INDEX = "test_index.get",

    // Test List Resources
    LIST_ALL_TEST_LISTS = "test_list.list_all",
    GET_TEST_LIST = "test_list.get",

    // Key Resources
    LIST_ALL_KEYS = "key.list_all",
    GET_KEY = "key.get",
    ADD_KEY = "key.add",

    // Test Request Resources
    LIST_ALL_TEST_REQUESTS = "test_request.list_all",
    GET_TEST_REQUEST = "test_request.get",
    ADD_TEST_REQUEST = "test_request.add",
}
