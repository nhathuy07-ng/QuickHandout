export const appState = {
  auth: {
    signedIn: false,
    instanceUrl: null,
    userId: null,
    userName: null,
    insecureStorage: false
  },
  courses: [],
  courseNamesById: {}, // Record<string, string> cached courseId -> courseName mapping
  rules: [],
  isOnline: true,
  activeTab: "course-files", // "course-files" | "downloads" | "organize"

  courseFiles: {
    selection: null, // { kind: "course", id: number } | { kind: "rule", id: string, courseId: number } | null
    currentRule: undefined, // Rule | undefined (defined when selection.kind === "rule", undefined in Course view)
    modules: [],
    filesByDir: new Map(), // Map<string, Set<string>>
    missingFiles: [],
    defaultDownloadsDir: null,
    searchQuery: "",
    activeLoadId: 0,
    isLoadingCourses: false,
    batch: null // null | { id: number, kind: "missing" | "all", ruleId: string, completed: number, total: number, cancelRequested: boolean, activeRequestId: string | null }
  },

  downloads: {
    selection: { kind: "all", id: "all" }, // { kind: "all", id: "all" } | { kind: "downloads-folder", id: "downloads" } | { kind: "rule", id: string, courseId: number }
    downloadsDir: null,
    courseGroups: [],
    searchQuery: "",
    activeScanId: 0,
    isScanning: false
  },

  organize: {
    screen: "list", // "list" | "editor" | "import"
    listSearchQuery: "",
    editor: {
      selectedCourseId: null,
      folderPath: null,
      folderName: null,
      previewFiles: [],
      previewLoadId: 0
    },
    importReview: {
      pendingRules: [],
      stagedByRuleId: new Map() // Map<string, { action: "pick" | "keep-null" | "remove", dir: { path, name } | null }>
    }
  },

  missingPopup: {
    isOpen: false,
    missingRules: [],
    stagedByRuleId: new Map() // Map<string, { action: "pick" | "keep-null" | "remove", dir: { path, name } | null }>
  },

  ui: {
    shell: null,
    courseFilesTab: null,
    downloadsTab: null,
    organizeTab: null,
    organizeList: null,
    ruleEditor: null,
    importRules: null,
    missingPopup: null
  }
};
