# CodeGate - مشروع تطوير بوابة جودة الكود

## 📋 نظرة عامة على المشروع

**CodeGate** هو أداة تحليل جودة كود (Code Quality Gate) تعتمد على الخوارزميات النقية (بدون AI خارجي) تعمل كـ:
- **GitHub Action** في CI/CD
- **CLI Tool** للتطوير المحلي
- **Library** قابلة للاستخدام البرمجي

**الهدف:** كشف التعقيد الدوري (Cyclomatic)، التعقيد المعرفي (Cognitive)، الاعتمادات الدائرية (Circular Dependencies)، والكود الميت (Dead Code) - مع تقارير SARIF/Markdown/JSON.

---

## ✅ ما تم إنجازه (المرحلة 1: النواة الخوارزمية)

### هيكل المونوريبو (Monorepo Structure)
```
codegate/
├── package.json              # Root workspace مع Turborepo
├── turbo.json                # Pipeline configuration
├── tsconfig.base.json        # TypeScript base config
├── packages/
│   ├── core/                 # 🧠 القلب الخوارزمي
│   │   ├── src/
│   │   │   ├── types.ts      # جميع أنواع TypeScript المشتركة
│   │   │   ├── complexity/
│   │   │   │   ├── cyclomatic.ts    # خوارزمية McCabe Cyclomatic
│   │   │   │   ├── cognitive.ts     # خوارزمية Cognitive (SonarSource)
│   │   │   │   └── index.ts
│   │   │   ├── graph/
│   │   │   │   ├── dependency-graph.ts  # بناء граф الاعتماديات + كشف الدوائر
│   │   │   │   ├── dead-code.ts         # كشف الكود الميت (Reachability)
│   │   │   │   └── index.ts
│   │   │   ├── analyze.ts    # منسق التحليل الرئيسي
│   │   │   └── index.ts      # Entry point
│   │   └── tests/            # اختبارات شاملة (5 ملفات)
│   ├── types/                # Re-export للأنواع
│   ├── config/               # Zod schema للتكوين
│   └── reporters/            # مولدات التقارير
│       ├── json.ts           # JSON Reporter
│       ├── sarif.ts          # SARIF Reporter (GitHub Security tab)
│       ├── markdown.ts       # Markdown Reporter (PR comments)
│       └── index.ts
├── apps/
│   ├── cli/                  # (قيد التطوير - الأسبوع 2)
│   └── action/               # (قيد التطوير - الأسبوع 2)
└── landing/                  # (الأسبوع 3)
```

### الخوارزميات المطبقة بالتفصيل

#### 1. Cyclomatic Complexity (McCabe)
**الملف:** `packages/core/src/complexity/cyclomatic.ts`
- **المبدأ:** M = E - N + 2P، للـ function الواحد: decision points + 1
- **العقد المحسوبة:** `IfStatement`, `ConditionalExpression`, `SwitchCase`, `CatchClause`, `WhileStatement`, `DoWhileStatement`, `ForStatement`, `ForInStatement`, `ForOfStatement`, `LogicalExpression (&&, ||)`, `NullishCoalescingExpression (??)`, `OptionalCallExpression (?.)`, `OptionalMemberExpression (?.)`
- **المخرجات:** 
  - `calculateFileCyclomaticComplexity(code)` - تعقيد الملف كاملاً
  - `calculateCyclomaticComplexityPerFunction(code)` - تفصيل لكل دالة مع الموقع والتصدير

#### 2. Cognitive Complexity (SonarSource)
**الملف:** `packages/core/src/complexity/cognitive.ts`
- **المبدأ:** كل بنية تحكم تضيف 1 + nesting level
- **العقوبات الإضافية:**
  - Nesting: +1 لكل مستوى تداخل
  - Recursion: +1 للنداء الذاتي
  - Async/await/yield: حمل معرفي إضافي
- **العقد المحسوبة:** نفس Cyclomatic + `AwaitExpression`, `YieldExpression`
- **المخرجات:** `calculateCognitiveComplexityPerFunction(code)` و `calculateFileCognitiveComplexity(code)`

#### 3. Dependency Graph & Circular Detection
**الملف:** `packages/core/src/graph/dependency-graph.ts`
- **Parser:** Babel (@babel/parser + @babel/traverse) مع دعم TypeScript/JSX
- **الميزات:**
  - تحليل `import`/`export` بجميع أشكالها (default, named, namespace, re-export, type-only)
  - حل المسارات النسبية مع الامتدادات (.js, .ts, .jsx, .tsx, .mjs, .cjs) + index files
  - كشف الاستيرادات الخارجية (npm packages) وتمييزها
  - **Tarjan's Algorithm** لكشف الدوائر الدائرية
  - استنتاج نقاط الدخول (Entry Points): ملفات لا يستوردها أحد داخلياً
- **المخرجات:** `DependencyGraph` مع `nodes`, `edges`, `circularDependencies`, `entryPoints`

#### 4. Dead Code Detection (Reachability Analysis)
**الملف:** `packages/core/src/graph/dead-code.ts`
- **الخوارزمية:** BFS من نقاط الدخول عبر граф الاعتماديات
- **نوعان من الكود الميت:**
  1. **Unreachable Files:** ملفات لا يمكن الوصول لها من أي entry point
  2. **Unused Exports:** صادرات في ملفات قابلة للوصول لكن لا يستوردها أحد
- **إصداران:**
  - `findDeadCode(graph)` - مستوى الملف (بسيط)
  - `findDeadCodeSpecifierLevel(graph, importDetails)` - مستوى الـ specifier (دقيق، يحتاج import details)

#### 5. منسق التحليل الرئيسي
**الملف:** `packages/core/src/analyze.ts`
- **الوظيفة:** `analyzeProject(options)` - ينسق كل الخوارزميات
- **المدخلات:** `rootDir`, `entryPoints`, `thresholds`, `ignorePatterns`, `extensions`
- **المخرجات:** `ProjectAnalysis` مع:
  - `files[]`: تحليل كل ملف (تعقيدات، دوال، أصناف)
  - `graph`: граф الاعتماديات
  - `deadCode`: نتائج الكود الميت
  - `summary`: إحصائيات مجمعة

### مولدات التقارير (Reporters)

| الملف | التنسيق | الاستخدام |
|--------|----------|-----------|
| `json.ts` | JSON | استهلاك برمجي، APIs |
| `sarif.ts` | SARIF 2.1.0 | GitHub Security tab، VS Code |
| `markdown.ts` | Markdown | تعليقات PR، README، تقارير بشرية |

### الاختبارات (Test Suite)
**الموقع:** `packages/core/tests/`
| الملف | ما يختبر | عدد الاختبارات |
|--------|-----------|---------------|
| `cyclomatic.test.ts` | Cyclomatic complexity | 9 |
| `cognitive.test.ts` | Cognitive complexity | 8 |
| `dependency-graph.test.ts` | Graph building + circular deps | 4 |
| `dead-code.test.ts` | Dead code detection | 3 |
| `analyze.test.ts` | Integration test كامل | 2 |

---

## 🔄 ما يتم العمل عليه حالياً (الأسبوع 1 - تكملة)

### المتبقي فوراً:
1. **تثبيت التبعيات وتشغيل الاختبارات**
   ```bash
   cd codegate && npm install && npm test
   ```
2. **إصلاح أي أخطاء TypeScript/Logic** تظهر أثناء الاختبار

### بمجرد مرور `npm test`:
- النواة الخوارزمية **مكتملة وجاهزة للاستخدام**
- يمكن بناء CLI و GitHub Action فوقها مباشرة

---

## 📅 خطة الأسابيع القادمة

### الأسبوع 2: Productization (CLI + GitHub Action)
| اليوم | المهمة | المخرج |
|------|--------|--------|
| سبت | **CLI (`apps/cli/`)** - Commander.js، `analyze` command، output formats | `npx codegate analyze` |
| أحد | **Config Loading** - قراءة `codegate.config.yml` (js-yaml) | ملف تكوين حقيقي |
| اثنين | **GitHub Action (`apps/action/`)** - JS Action، SARIF upload، PR comment | `.github/workflows/codegate.yml` |
| ثلاثاء | **License Validation** - Lemon Squeezy webhook، API key check | Free/Private tier enforcement |
| أربعاء | **نشر npm** - `@codegate/cli`، `@codegate/core`، `@codegate/reporters` | Packages عامة |
| خميس | **GitHub Marketplace** - تقديم Action، توثيق | متاح للتثبيت |
| جمعة | **اختبار واقعي** على 3 مشاريع open source | MVP جاهز |

### الأسبوع 3: Landing + Marketing
| المهمة | الوصف |
|--------|--------|
| Landing Page | Next.js + Tailwind، SEO، Demo فيديو |
| Documentation | `/docs` مع Getting Started، Config Reference، CI/CD Integration |
| Content Marketing | مقال "How I built CodeGate"، فيديوهات قصيرة، Twitter/Dev.to |

### الأسبوع 4+: نمو مستدام
- Features يطلبها المستخدمون (TypeScript strictness، coverage gate، monorepo support)
- VS Code Extension
- تحسين الأداء (caching، incremental analysis)
- الهدف: $100-500/شهر في 3-4 شهور

---

## 💰 نموذج العمل والدفع (Under 18 في مصر)

### Lemon Squeezy (Merchant of Record) ✅
- **يعمل تحت 18 سنة** - هم يتعاملون كتاجر رسمي
- **الحل العملي:** حساب بنكي Youth (متاح من 16 سنة في CIB، Alex Bank، QNB) باسمك
- **البديل:** حساب ولي أمر + موافقة عائلية
- **العمولة:** ~5% + $0.50 प्रति معاملة

### التسعير المقترح
| الخطة | السعر | الميزات |
|-------|-------|---------|
| **Free** | $0 | Public repos فقط، جميع الميزات |
| **Pro** | $10/شهر/مستودع | Private repos، لا حدود |
| **Team** | $49/شهر | حتى 10 مستودعات، أولوية دعم |

---

## 🛠️ التقنيات المستخدمة

| الفئة | الأدوات |
|--------|---------|
| **Monorepo** | Turborepo، npm workspaces |
| **Language** | TypeScript 5.4 (Strict mode) |
| **Build** | tsdown (fast، يعتمد على Rolldown) |
| **Testing** | Vitest |
| **Parsing** | @babel/parser، @babel/traverse، @babel/types |
| **Validation** | Zod |
| **Linting** | ESLint + TypeScript ESLint |
| **Formatting** | Prettier |
| **Release** | Changesets |

---

## 📝 ملاحظات هامة للمطور

### قرارات التصميم الرئيسية
1. **Zero External Dependencies في الخوارزميات** - فقط Babel للـ parsing
2. **Pure Functions** - سهلة الاختبار، لا side effects
3. **Per-Function Analysis** - ليس مستوى الملف فقط، بل كل دالة على حدة
4. **Graph-Based** - الاعتمادات الدائرية والكود الميت يستخدمان نفس граф
5. **SARIF Native** - تكامل أصيل مع GitHub Security tab

### مشاكل معروفة / TODO في الكود الحالي
1. **Class Complexity** - غير مطبقة بالكامل (فارغة في `analyze.ts`)
2. **Function Params/Async/Generator** - قيم افتراضية، تحتاج استخراج من AST
3. **Specifier-Level Dead Code** - تحتاج `importDetails` من parser (مخطط لها)
4. **Type-Only Imports/Exports** - معاملة خاصة في dead code
5. **Performance** - المشاريع الكبيرة قد تحتاج caching/incremental

### كيفية إضافة خوارزمية جديدة
1. أضف الدالة في `packages/core/src/` (مجلد جديد أو موجود)
2. أضف الـ types في `types.ts`
3. ادمج في `analyze.ts`
4. أضف reporter في `reporters/`
5. اكتب اختبارات في `tests/`

---

## 🚀 كيفية التشغيل (للمطور)

```bash
# 1. استنساخ/الدخول للمشروع
cd codegate

# 2. تثبيت التبعيات
npm install

# 3. تشغيل الاختبارات
npm test

# 4. البناء
npm run build

# 5. تشغيل تحليل على مشروع تجريبي
# (سيتوفر بعد بناء CLI في الأسبوع 2)
```

---

## 📞 التواصل والأسئلة

**المطور:** محمد هشام (@glm7md)
**الريبو:** https://github.com/glm7md/codegate
**الهدف:** مشروع يدر دخل دولار + بورتفوليو قوي لكلية هندسة

---

*آخر تحديث: 2027-01-01 - المرحلة 1 مكتملة، جاهز للأسبوع 2*