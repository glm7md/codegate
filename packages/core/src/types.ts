// Shared types for core algorithms

export interface Position {
  line: number;
  column: number;
}

export interface Location {
  start: Position;
  end: Position;
}

export interface FileAnalysis {
  path: string;
  language: 'javascript' | 'typescript' | 'jsx' | 'tsx';
  cyclomaticComplexity: ComplexityResult;
  cognitiveComplexity: ComplexityResult;
  functions: FunctionComplexity[];
  classes: ClassComplexity[];
}

export interface ComplexityResult {
  score: number;
  threshold: number;
  exceeded: boolean;
  details: ComplexityDetail[];
}

export interface ComplexityDetail {
  name: string;
  type: 'function' | 'method' | 'class' | 'arrow' | 'block';
  complexity: number;
  cognitiveComplexity: number;
  location: Location;
  isExported: boolean;
}

export interface FunctionComplexity {
  name: string;
  type: 'function' | 'method' | 'arrow' | 'constructor';
  cyclomatic: number;
  cognitive: number;
  location: Location;
  params: number;
  isAsync: boolean;
  isGenerator: boolean;
  isExported: boolean;
}

export interface ClassComplexity {
  name: string;
  cyclomatic: number;
  cognitive: number;
  location: Location;
  methods: FunctionComplexity[];
  isExported: boolean;
}

export interface DependencyNode {
  path: string;
  imports: string[];
  exports: ExportInfo[];
  isEntry: boolean;
  isExternal: boolean;
}

export interface ExportInfo {
  name: string;
  type: 'default' | 'named' | 'namespace' | 'reexport';
  isType: boolean;
}

export interface DependencyGraph {
  nodes: Map<string, DependencyNode>;
  edges: Map<string, Set<string>>;
  circularDependencies: string[][];
  entryPoints: string[];
}

export interface DeadCodeResult {
  unusedExports: UnusedExport[];
  unreachableFiles: string[];
  summary: {
    totalExports: number;
    unusedExports: number;
    unreachableFiles: number;
  };
}

export interface UnusedExport {
  file: string;
  exportName: string;
  type: 'default' | 'named' | 'namespace';
  isTypeOnly: boolean;
  location: Location;
}

export interface ProjectAnalysis {
  files: FileAnalysis[];
  graph: DependencyGraph;
  deadCode: DeadCodeResult;
  findings: Finding[];
  summary: ProjectSummary;
  timestamp: string;
}

export interface Finding {
  ruleId: 'complexity-cyclomatic' | 'complexity-cognitive' | 'circular-dependency' | 'unused-export' | 'unreachable-file';
  file: string;
  message: string;
  confidence: number;
  fingerprint: string;
  metricValue?: number;
  relatedFiles?: string[];
}

export interface ProjectSummary {
  totalFiles: number;
  totalLines: number;
  totalFunctions: number;
  totalClasses: number;
  avgCyclomaticComplexity: number;
  maxCyclomaticComplexity: number;
  avgCognitiveComplexity: number;
  maxCognitiveComplexity: number;
  circularDependencies: number;
  deadExports: number;
  unreachableFiles: number;
  filesExceedingThreshold: number;
  healthScore: number;
}
