export const appState = {
  auth: {
    signedIn: false,
    baseUrl: null,
    userName: null,
    insecureStorage: false
  },
  courses: [],
  rules: [],
  activeTab: "download", // "download" | "organize"

  download: {
    selection: null, // { kind: "course", id: number } | { kind: "rule", id: string, courseId: number } | null
    modules: [],
    filesByDir: new Map(), // Map<string, Set<string>>
    searchQuery: "",
    activeLoadId: 0,
    isLoadingCourses: false,
    isBatchRunning: false
  },

  organize: {
    screen: "list", // "list" | "editor" | "import"
    listSearchQuery: "",
    editor: {
      mode: "create", // "create" | "edit"
      editingRuleId: null,
      selectedCourseId: null,
      folderPath: null,
      folderName: null,
      previewFiles: [],
      previewLoadId: 0
    },
    importReview: {
      pendingRules: [],
      stagedByRuleId: new Map(), // Map<string, { action: "pick" | "keep-null" | "remove", dir: { path, name } | null }>
      eraseExisting: false
    }
  },

  missingPopup: {
    isOpen: false,
    missingRules: [],
    stagedByRuleId: new Map() // Map<string, { action: "pick" | "keep-null" | "remove", dir: { path, name } | null }>
  },

  ui: {
    shell: null,
    downloadTab: null,
    organizeTab: null,
    organizeList: null,
    ruleEditor: null,
    importRules: null,
    missingPopup: null
  }
};
