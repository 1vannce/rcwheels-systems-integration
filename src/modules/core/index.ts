// Public API of the core module: export services and types only.
export { actionFailure } from "./services/action-result.service";
export {
  canUploadAttachment,
  getAttachmentDownloadUrl,
  listAttachments,
  uploadAttachment,
} from "./services/attachment.service";
export {
  listLatestAuditActivity,
  recordAudit,
  recordBlockedAction,
  runBusinessEvent,
} from "./services/audit.service";
export {
  DASHBOARD_BUDGET,
  dashboardConfigByRole,
  getDashboardConfigForRole,
} from "./services/dashboard-config.service";
export {
  authorizeRole,
  authorizeScreen,
  roleIsAllowed,
} from "./services/authorization.service";
export { findScreenByPath, getNavigationForRole } from "./services/navigation.service";
export {
  countUnreadNotifications,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  notifyRoles,
  notifyUsers,
} from "./services/notification.service";
export { listUserNamesService } from "./services/user.service";
export { listUsersService } from "./services/user-directory.service";
export {
  changeUserRoleService,
  createUserService,
  deactivateUserService,
  reactivateUserService,
  resetUserPasswordService,
  setUserApproverService,
} from "./services/user-management.service";
export { getVisibleScreensForRole, roleCanAccessScreen } from "./services/role-access.service";
export {
  getCurrentUser,
  requireRole,
  requireScreen,
  requireUser,
} from "./services/session.service";
export type { ActionResult } from "./types/action-result.type";
export type {
  Attachment,
  AttachmentTarget,
  AttachmentTargetKind,
} from "./types/attachment.type";
export type { AuditEntry } from "./types/audit.type";
export type {
  ActionPanelConfig,
  ActionPanelData,
  ActionPanelRow,
  DashboardAccent,
  DashboardHeaderLink,
  DashboardIconName,
  DashboardKpi,
  DashboardKpiConfig,
  DashboardMainTable,
  DashboardOverview,
  DashboardTableRow,
  RoleDashboardConfig,
} from "./types/dashboard.type";
export { BlockedActionError, ForbiddenError, InvalidInputError } from "./types/error.type";
export type {
  ExceptionCategory,
  ExceptionRow,
  ExceptionSeverity,
} from "./types/exception-row.type";
export {
  exceptionCategories,
  exceptionCategoryLabels,
  exceptionSeverities,
  exceptionSeverityLabels,
} from "./types/exception-row.type";
export type { FormModule, FormRow, FormStatusTone, FormType } from "./types/form-row.type";
export { formModules, formTypeLabels, formTypes } from "./types/form-row.type";
export type { NavigationGroup, NavigationItem } from "./types/navigation.type";
export type { AppNotification } from "./types/notification.type";
export type { AppRole, AppScreen } from "./types/role.type";
export { appRoles, appScreens, roleLabels } from "./types/role.type";
export type { AppUser, UserDirectoryRow } from "./types/user.type";
export type {
  InFlightPurchaseRef,
  InFlightRow,
  InFlightStage,
} from "./types/in-flight-row.type";
export { inFlightStageLabels, inFlightStages } from "./types/in-flight-row.type";
// Pure helpers the register, related-forms, and in-flight pages share.
export {
  filterFormRows,
  formRowScopes,
  formRowSortKeys,
  mergeFormRows,
  paginateRows,
  sortFormRows,
} from "./utils/form-row.util";
export type {
  FormRowFilters,
  FormRowScope,
  FormRowSortKey,
  Page,
} from "./utils/form-row.util";
