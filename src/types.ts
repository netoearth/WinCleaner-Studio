export type ActiveTab =
  | 'cleaner'
  | 'dev_artifacts'
  | 'duplicates'
  | 'large_files'
  | 'uninstaller'
  | 'startup'
  | 'health'
  | 'code_engine';

export type CleanerCategory = 'windows' | 'browser' | 'app' | 'developer' | 'ai_models' | 'system';

export interface CleanableFile {
  id: string;
  path: string;
  name: string;
  sizeBytes: number;
  modified: string;
  category: CleanerCategory;
  isSafe: boolean;
}

export interface CleanerRule {
  id: string;
  category: CleanerCategory;
  name: string;
  description: string;
  pathPattern: string;
  paths?: string[];
  win32ApiNote: string;
  risk: 'safe' | 'notice' | 'caution';
  rebuildable?: boolean;
  impactNote?: string;
  sizeBytes: number;
  fileCount: number;
  selected: boolean;
  files: CleanableFile[];
}

export interface DryRunRulePreview {
  id: string;
  name: string;
  risk: 'safe' | 'notice' | 'caution';
  bytes: number;
  files: number;
  paths: string[];
}

export interface DryRunReport {
  totalBytes: number;
  totalFiles: number;
  items: DryRunRulePreview[];
  logs: string[];
}

export interface DevArtifactItem {
  id: string;
  projectName: string;
  projectPath: string;
  artifactType:
    | 'node_modules'
    | 'rust_target'
    | 'python_venv'
    | 'python_cache'
    | 'frontend_build'
    | 'java_gradle'
    | 'dotnet_build';
  folderName: string;
  path: string;
  sizeBytes: number;
  fileCount: number;
  lastModified: string;
  daysStale: number;
  rebuildCommand: string;
  selected: boolean;
}

export interface SpaceNode {
  name: string;
  path: string;
  sizeBytes: number;
  isDirectory: boolean;
  fileCount: number;
  percent: number;
  extension?: string;
  truncated?: boolean;
  children?: SpaceNode[];
}

export interface ItemExplanation {
  title: string;
  whatIsIt: string;
  safeToDelete: 'safe' | 'notice' | 'caution';
  safetyVerdict: string;
  impactAfterDelete: string;
  rebuildable: boolean;
  source: 'builtin' | 'ai';
}

export interface DuplicateFileItem {
  id: string;
  path: string;
  folder: string;
  sizeBytes: number;
  modified: string;
  selected: boolean;
}

export interface DuplicateGroup {
  id: string;
  name: string;
  extension: string;
  hash: string;
  sizeBytes: number; // size per file
  totalWastedBytes: number;
  category: 'video' | 'installer' | 'document' | 'archive' | 'audio' | 'image' | 'code';
  files: DuplicateFileItem[];
}

export interface LargeFileItem {
  id: string;
  name: string;
  path: string;
  folder: string;
  extension: string;
  sizeBytes: number;
  modified: string;
  category: 'iso_disk' | 'installer' | 'media' | 'archive' | 'database' | 'temp_cache';
  drive: string;
}

export interface InstalledApp {
  id: string;
  name: string;
  publisher: string;
  version: string;
  installDate: string;
  sizeBytes: number;
  iconType: 'browser' | 'dev' | 'game' | 'utility' | 'system';
  isMsi: boolean;
  isBloatware: boolean;
  uninstallString: string;
  quietUninstallString?: string;
  installLocation: string;
  registryKey: string;
  leftoverFolders: string[];
  leftoverRegistryKeys: string[];
}

export interface StartupItem {
  id: string;
  name: string;
  publisher: string;
  command: string;
  location: 'HKCU\\Run' | 'HKLM\\Run' | 'Startup Folder' | 'Task Scheduler';
  impact: 'High' | 'Medium' | 'Low';
  enabled: boolean;
  fileSizeEstimate: string;
}

export interface DriveInfo {
  letter: string;
  label: string;
  totalBytes: number;
  usedBytes: number;
  freeBytes: number;
  fileSystem: string;
  isSystemDrive: boolean;
}

export interface DiskSpaceCategory {
  id: 'system' | 'apps' | 'personal' | 'cache' | 'free';
  name: string;
  bytes: number;
  color: string;
  description: string;
  pathExamples: string;
}

export interface SmartAttribute {
  id: string;
  name: string;
  current: number;
  worst: number;
  threshold: number;
  raw: string;
  status: 'good' | 'warning' | 'critical';
}

export interface DiskSmartInfo {
  diskIndex: number;
  letter: string;
  model: string;
  interface: 'NVMe PCIe 4.0 x4' | 'SATA 6Gb/s';
  firmware: string;
  serialNumber: string;
  temperatureC: number;
  temperatureStatus: 'normal' | 'warm' | 'hot';
  healthPercent: number;
  healthStatus: 'good' | 'caution' | 'bad';
  remainingLifePercent: number;
  totalHostWritesTB: number;
  tbwRatingTB: number;
  powerOnHours: number;
  powerOnCount: number;
  unsafeShutdowns: number;
  reallocatedSectors: number;
  wearLevelingCount: number;
  attributes: SmartAttribute[];
  win32IoApi: string;
}

export interface ScanProgressState {
  isScanning: boolean;
  isCleaning: boolean;
  currentOperation: string;
  progressPercent: number;
  scannedFilesCount: number;
  foundJunkBytes: number;
}

export interface AiCleanupSuggestion {
  id: string;
  category: 'junk' | 'duplicates' | 'apps' | 'large_files' | 'dev_artifacts';
  title: string;
  potentialBytes: number;
  priority: 'high' | 'medium' | 'low';
  reason: string;
  actionLabel: string;
  targetTab: ActiveTab;
}
