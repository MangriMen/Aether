import { commands as applicationBindings } from '@/platform/bindings/application';
import { commands as authBindings } from '@/platform/bindings/auth';
import {
  commands as eventsBindings,
  events as eventsRawEvents,
} from '@/platform/bindings/events';
import {
  commands as gameLogBindings,
  events as gameLogRawEvents,
} from '@/platform/bindings/game-log';
import {
  commands as instanceBindings,
  events as instanceRawEvents,
} from '@/platform/bindings/instance';
import {
  commands as javaBindings,
  events as javaRawEvents,
} from '@/platform/bindings/java';
import { commands as minecraftBindings } from '@/platform/bindings/minecraft';
import {
  commands as pluginsBindings,
  events as pluginsRawEvents,
} from '@/platform/bindings/plugin';
import {
  commands as processBindings,
  events as processRawEvents,
} from '@/platform/bindings/process';
import { commands as settingsBindings } from '@/platform/bindings/settings';
import { commands as updateBindings } from '@/platform/bindings/update';

import { withIdempotency, withoutInvokeOptions } from './tauri';

const applicationRawCommands = withoutInvokeOptions(applicationBindings);
const authRawCommands = withoutInvokeOptions(authBindings);
const eventsRawCommands = withoutInvokeOptions(eventsBindings);
const gameLogRawCommands = withoutInvokeOptions(gameLogBindings);
const instanceRawCommands = withoutInvokeOptions(instanceBindings);
const javaRawCommands = withoutInvokeOptions(javaBindings);
const minecraftRawCommands = withoutInvokeOptions(minecraftBindings);
const pluginsRawCommands = withoutInvokeOptions(pluginsBindings);
const processRawCommands = withoutInvokeOptions(processBindings);
const settingsRawCommands = withoutInvokeOptions(settingsBindings);
const updateRawCommands = withoutInvokeOptions(updateBindings);

// Every command that changes something goes through `withIdempotency`; one that only reads,
// or refreshes what it reads, does not.

export const authCommands = {
  listAccounts: authRawCommands.listAccounts,
  createOfflineAccount: withIdempotency(authRawCommands.createOfflineAccount),
  changeAccount: withIdempotency(authRawCommands.changeAccount),
  logout: withIdempotency(authRawCommands.logout),
};

export const updateCommands = {
  checkForUpdates: updateRawCommands.checkForUpdates,
  installUpdate: withIdempotency(updateRawCommands.installUpdate),
  gamesCarryOnUpdate: updateRawCommands.gamesCarryOnUpdate,
};

export const pluginsCommands = {
  import: withIdempotency(pluginsRawCommands.import),
  previewPluginImport: pluginsRawCommands.previewPluginImport,
  sync: withIdempotency(pluginsRawCommands.sync),
  list: pluginsRawCommands.list,
  get: pluginsRawCommands.get,
  listSkippedDirs: pluginsRawCommands.listSkippedDirs,
  remove: withIdempotency(pluginsRawCommands.remove),
  enable: withIdempotency(pluginsRawCommands.enable),
  forceEnable: withIdempotency(pluginsRawCommands.forceEnable),
  previewPluginPermissions: pluginsRawCommands.previewPluginPermissions,
  confirmPluginPermissions: withIdempotency(
    pluginsRawCommands.confirmPluginPermissions,
  ),
  declineNewPluginAccess: withIdempotency(
    pluginsRawCommands.declineNewPluginAccess,
  ),
  disable: withIdempotency(pluginsRawCommands.disable),
  reload: withIdempotency(pluginsRawCommands.reload),
  getSettings: pluginsRawCommands.getSettings,
  getReadme: pluginsRawCommands.getReadme,
  editSettings: withIdempotency(pluginsRawCommands.editSettings),
  grantFolderAccess: withIdempotency(pluginsRawCommands.grantFolderAccess),
  grantHostAccess: withIdempotency(pluginsRawCommands.grantHostAccess),
  grantLocalHostAccess: withIdempotency(
    pluginsRawCommands.grantLocalHostAccess,
  ),
  isWideAllowedHost: pluginsRawCommands.isWideAllowedHost,
  openPluginsFolder: withIdempotency(pluginsRawCommands.openPluginsFolder),
  getApiVersion: pluginsRawCommands.getApiVersion,
  listPendingCommandApprovals: pluginsRawCommands.listPendingCommandApprovals,
  answerCommandApproval: withIdempotency(
    pluginsRawCommands.answerCommandApproval,
  ),
  getPluginSource: pluginsRawCommands.getPluginSource,
  checkForUpdates: pluginsRawCommands.checkForUpdates,
  previewPluginUpdate: pluginsRawCommands.previewPluginUpdate,
  updatePlugin: withIdempotency(pluginsRawCommands.updatePlugin),
  getAvailableProviders: pluginsRawCommands.getAvailableProviders,
  listPluginReleases: pluginsRawCommands.listPluginReleases,
  previewPluginRelease: pluginsRawCommands.previewPluginRelease,
  installPluginFromProvider: withIdempotency(
    pluginsRawCommands.installPluginFromProvider,
  ),
};

export const settingsCommands = {
  get: settingsRawCommands.get,
  edit: withIdempotency(settingsRawCommands.edit),
  getMaxRam: settingsRawCommands.getMaxRam,
  listSystemFonts: settingsRawCommands.listSystemFonts,
  clearCache: withIdempotency(settingsRawCommands.clearCache),
  getCacheUsage: settingsRawCommands.getCacheUsage,
  isCacheBusy: settingsRawCommands.isCacheBusy,
  getStorageUsage: settingsRawCommands.getStorageUsage,
  getDefaultInstanceSettings: settingsRawCommands.getDefaultInstanceSettings,
  editDefaultInstanceSettings: withIdempotency(
    settingsRawCommands.editDefaultInstanceSettings,
  ),
  getAppSettings: settingsRawCommands.getAppSettings,
  editAppSettings: withIdempotency(settingsRawCommands.editAppSettings),
};

export const instanceCommands = {
  create: withIdempotency(instanceRawCommands.create),
  createWithContent: withIdempotency(instanceRawCommands.createWithContent),
  import: withIdempotency(instanceRawCommands.import),
  listImporters: instanceRawCommands.listImporters,
  listOptionalFilesOfSource: instanceRawCommands.listOptionalFilesOfSource,
  listOptionalFilesOfInstance: instanceRawCommands.listOptionalFilesOfInstance,
  list: instanceRawCommands.list,
  listBroken: instanceRawCommands.listBroken,
  removeBroken: withIdempotency(instanceRawCommands.removeBroken),
  getPinned: instanceRawCommands.getPinned,
  pin: withIdempotency(instanceRawCommands.pin),
  unpin: withIdempotency(instanceRawCommands.unpin),
  listGroups: instanceRawCommands.listGroups,
  createGroup: withIdempotency(instanceRawCommands.createGroup),
  editGroup: withIdempotency(instanceRawCommands.editGroup),
  moveGroup: withIdempotency(instanceRawCommands.moveGroup),
  removeGroup: withIdempotency(instanceRawCommands.removeGroup),
  get: instanceRawCommands.get,
  getDir: instanceRawCommands.getDir,
  install: withIdempotency(instanceRawCommands.install),
  update: withIdempotency(instanceRawCommands.update),
  checkPackUpdate: instanceRawCommands.checkPackUpdate,
  listPackFiles: instanceRawCommands.listPackFiles,
  choosePackFiles: withIdempotency(instanceRawCommands.choosePackFiles),
  removePackFile: withIdempotency(instanceRawCommands.removePackFile),
  edit: withIdempotency(instanceRawCommands.edit),
  remove: withIdempotency(instanceRawCommands.remove),
  launch: withIdempotency(instanceRawCommands.launch),
  listLaunching: instanceRawCommands.listLaunching,
  stop: withIdempotency(instanceRawCommands.stop),
  importContents: withIdempotency(instanceRawCommands.importContents),
  listContent: instanceRawCommands.listContent,
  listContents: instanceRawCommands.listContents,
  getContentFilePath: instanceRawCommands.getContentFilePath,
  installContent: withIdempotency(instanceRawCommands.installContent),
  previewContentInstall: instanceRawCommands.previewContentInstall,
  enableContents: withIdempotency(instanceRawCommands.enableContents),
  disableContents: withIdempotency(instanceRawCommands.disableContents),
  findContentDependents: instanceRawCommands.findContentDependents,
  linkContentSources: withIdempotency(instanceRawCommands.linkContentSources),
  unlinkContentSource: withIdempotency(instanceRawCommands.unlinkContentSource),
  removeContents: withIdempotency(instanceRawCommands.removeContents),
  listContentProviders: instanceRawCommands.listContentProviders,
  searchContent: instanceRawCommands.searchContent,
  getSearchCapabilities: instanceRawCommands.getSearchCapabilities,
  checkCompatibility: instanceRawCommands.checkCompatibility,
  getContent: instanceRawCommands.getContent,
  listContentVersion: instanceRawCommands.listContentVersion,
  getContentVersion: instanceRawCommands.getContentVersion,
  editIcon: withIdempotency(instanceRawCommands.editIcon),
  previewIcon: withIdempotency(instanceRawCommands.previewIcon),
  clearIconPreview: withIdempotency(instanceRawCommands.clearIconPreview),
  listContentInstalls: instanceRawCommands.listContentInstalls,
};

export const gameLogCommands = {
  listLogs: gameLogRawCommands.listLogs,
  readLog: gameLogRawCommands.readLog,
};

export const javaCommands = {
  list: javaRawCommands.list,
  edit: withIdempotency(javaRawCommands.edit),
  remove: withIdempotency(javaRawCommands.remove),
  install: withIdempotency(javaRawCommands.install),
  testJre: javaRawCommands.testJre,
  discover: javaRawCommands.discover,
  getActiveInstallations: javaRawCommands.getActiveInstallations,
};

export const minecraftCommands = {
  getMinecraftVersionManifest: minecraftRawCommands.getMinecraftVersionManifest,
  getLoaderVersionManifest: minecraftRawCommands.getLoaderVersionManifest,
};

export const processCommands = {
  list: processRawCommands.list,
  takeSkippedHookNotices: withIdempotency(
    processRawCommands.takeSkippedHookNotices,
  ),
};

export const eventsCommands = {
  listProgressBars: eventsRawCommands.listProgressBars,
  cancelProgress: withIdempotency(eventsRawCommands.cancelProgress),
};

export const applicationCommands = {
  recreateWindow: withIdempotency(applicationRawCommands.recreateWindow),
  revealInExplorer: withIdempotency(applicationRawCommands.revealInExplorer),
  quitApp: withIdempotency(applicationRawCommands.quitApp),
  setCloseConfirmationReady: withIdempotency(
    applicationRawCommands.setCloseConfirmationReady,
  ),
};

// Re-export events from bindings
export const pluginsEvents = pluginsRawEvents;
export const instanceEvents = instanceRawEvents;
export const gameLogEvents = gameLogRawEvents;
export const processEvents = processRawEvents;
export const eventsEvents = eventsRawEvents;
export const javaEvents = javaRawEvents;
