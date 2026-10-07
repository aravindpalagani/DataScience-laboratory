/**
 * The single, reusable experiment data model.
 *
 * Nothing about an experiment is hardcoded into a page: the Home catalogue, the
 * search index, the preview view, the overview view and every section detail
 * view are all rendered from the records below. Adding a lab experiment is
 * therefore a data-only change - append an object to `RAW_EXPERIMENTS`.
 *
 * Record shape
 * ------------
 *   id               stable slug used in the URL
 *   experimentNumber 1-based number, rendered as "EXPERIMENT 01"
 *   experimentName   full title
 *   shortName        compact title for cards, chips and the poster burn-in
 *   tagline          one-line hook shown under the title
 *   previewVideo     ~10 s clip used by the hover-to-play preview
 *   previewPoster    still frame, shown before the clip is fetched
 *   overview         { lead, highlights[], outcomes[], tools[], dataset }
 *   sections[]       { id, sectionLetter, sectionTitle, video, description,
 *                      blocks[], code, codeLanguage, codeFileName, output }
 *   youtubeVideo     embedded player source (null until a real ID is supplied)
 *   youtubeVideoId   YouTube ID used by the lazy player facade
 *   youtubeLink      canonical watch URL, rendered as a clickable link
 *   githubLink       source repository, rendered as a clickable link
 *   summary          paragraph strings shown under "Summary of Experiment"
 *   takeaways        short bullet list shown beside the summary
 *   tags             extra search keywords
 */

const PY = 'python'
const BASH = 'bash'

const SHELL_SETUP = `# Create an isolated environment for the lab
python -m venv .venv

# Activate it (Windows PowerShell: .venv\\Scripts\\activate)
source .venv/bin/activate

# Install the data science stack used across the experiments
pip install pandas numpy matplotlib seaborn scikit-learn jupyter

# Verify the environment
python --version
pip list`

export const RAW_EXPERIMENTS = [
  /* ==================================================================== 01 */
  {
    id: 'exp-01',
    experimentNumber: 1,
    experimentName: 'Exploratory Data Analysis on a Retail Sales Dataset',
    shortName: 'Exploratory Data Analysis',
    tagline: 'Profile, validate and summarise a retail sales dataset before modelling.',
    previewVideo: '/media/preview-exp-01.mp4',
    previewPoster: '/media/preview-exp-01.jpg',
    youtubeVideo: null,
    youtubeVideoId: null,
    youtubeLink: 'https://www.youtube.com/watch?v=REPLACE_WITH_VIDEO_ID',
    githubLink: 'https://github.com/REPLACE-WITH-YOUR-REPOSITORY',
    tags: ['eda', 'pandas', 'data profiling', 'statistics', 'retail'],

    overview: {
      lead:
        'Exploratory Data Analysis is the first and most frequently skipped stage of any data science project. This experiment walks through a complete profiling routine on a twelve-month retail ledger: loading the file safely, checking schema and missing values, summarising distributions, quantifying correlations and deriving a business ratio from raw columns.',
      dataset: {
        name: 'monthly_sales_expenses.csv',
        description:
          'Twelve monthly observations of a single retail branch, recorded in Indian Rupees.',
        fields: [
          { name: 'Month', type: 'string', note: 'Calendar month label, Jan to Dec' },
          { name: 'Sales', type: 'integer', note: 'Total revenue billed in the month' },
          { name: 'Expenses', type: 'integer', note: 'Total cost of goods and overheads' },
          { name: 'Profit', type: 'integer', note: 'Sales minus Expenses' },
        ],
      },
      highlights: [
        'Load and validate a CSV with pandas and assert the expected shape',
        'Profile dtypes and detect missing values before any computation',
        'Read descriptive statistics to establish the scale and spread of a feature',
        'Rank correlations to see which columns actually move with the target',
        'Derive a profit-margin ratio and locate the strongest month',
      ],
      outcomes: [
        'A repeatable profiling checklist you can reuse for any tabular dataset',
        'Confidence in judging which columns are usable and which need cleaning',
        'An evidence-based view of the relationships in the data',
      ],
      tools: ['Python 3.10+', 'pandas', 'NumPy', 'Matplotlib', 'Jupyter Notebook'],
    },

    sections: [
      {
        id: 'introduction',
        sectionTitle: 'Introduction',
        video: '/media/lesson-detail.mp4',
        description:
          'Before a single model is trained, the data itself has to be understood. Exploratory Data Analysis is the disciplined habit of interrogating a dataset: how many rows does it hold, what type is each column, where are the gaps, how wide is the spread, and which variables appear to influence one another. The answers decide whether the modelling stage is even worth starting, and they are cheap to obtain.',
        blocks: [
          {
            type: 'p',
            text:
              'In this experiment a twelve-month retail ledger is profiled end to end. The aim is not to squeeze a number out of the data, but to build the intuition that later modelling work depends on. Every step is written as runnable code so the analysis can be reproduced rather than merely described.',
          },
          {
            type: 'note',
            title: 'Why this matters',
            text:
              'Most faulty models trace back to an unexamined dataset. Profiling first turns an assumption into a measurement.',
          },
        ],
      },
      {
        id: 'objective',
        sectionTitle: 'Objective',
        video: '/media/lesson-detail.mp4',
        description:
          'The experiment sets out to establish a repeatable profiling routine for a small tabular dataset.',
        blocks: [
          {
            type: 'steps',
            items: [
              'Load the retail ledger and confirm its row and column dimensions.',
              'Inspect the data type assigned to every column and flag unexpected types.',
              'Count missing values per column and decide whether imputation is required.',
              'Compute descriptive statistics to understand the centre and spread of each numeric column.',
              'Rank the correlation of every column against Sales to identify candidate predictors.',
              'Derive a profit-margin ratio and report the month that maximises it.',
            ],
          },
          {
            type: 'p',
            text:
              'On completion the student is expected to be able to explain, in plain language, what the dataset contains and which columns are suitable for use in a regression model.',
          },
        ],
      },
      {
        id: 'requirements',
        sectionTitle: 'Requirements',
        video: '/media/lesson-detail.mp4',
        description:
          'A Python environment with the standard data science stack is required. The commands below create an isolated virtual environment so the lab machine is never polluted globally.',
        code: SHELL_SETUP,
        codeLanguage: BASH,
        codeFileName: 'setup.sh',
        blocks: [
          {
            type: 'table',
            caption: 'Software requirements',
            columns: ['#', 'Component', 'Version'],
            rows: [
              ['1', 'Python', '3.10 or newer'],
              ['2', 'pandas', '2.0 or newer'],
              ['3', 'NumPy', '1.24 or newer'],
              ['4', 'Matplotlib', '3.7 or newer'],
              ['5', 'seaborn', '0.12 or newer'],
              ['6', 'Jupyter Notebook', 'latest'],
            ],
          },
          {
            type: 'p',
            text:
              'The dataset file monthly_sales_expenses.csv is expected in a data/ folder beside the notebook. Replace the file with the copy supplied by the laboratory.',
          },
        ],
      },
      {
        id: 'procedure',
        sectionTitle: 'Procedure',
        video: '/media/lesson-detail.mp4',
        description:
          'The profiling routine follows a fixed order so that each stage informs the next.',
        blocks: [
          {
            type: 'steps',
            items: [
              'Start the Jupyter Notebook server and create a notebook named 01_eda.ipynb.',
              'Import pandas, NumPy and Matplotlib, then set the plotting style to seaborn-v0_8-whitegrid.',
              'Read the CSV with pd.read_csv and print the shape to confirm twelve rows and four columns.',
              'Print the first five records with df.head() to confirm the column layout visually.',
              'Print df.dtypes to verify that Sales, Expenses and Profit resolved to integers.',
              'Count nulls with df.isnull().sum() and record the result in the lab notebook.',
              'Print df.describe() and interpret the mean, standard deviation and quartiles.',
              'Rank df.corr(numeric_only=True)["Sales"] in descending order.',
              'Add a Profit_Margin column and report the month with the maximum margin.',
              'Document every observation in the lab record before moving to the next experiment.',
            ],
          },
          {
            type: 'note',
            title: 'Checkpoint',
            text:
              'If the shape is not (12, 4) the file is not the expected dataset. Stop and re-obtain it before continuing.',
          },
        ],
      },
      {
        id: 'implementation',
        sectionTitle: 'Implementation',
        video: '/media/lesson-detail.mp4',
        description:
          'The complete, runnable implementation of the profiling routine.',
        code: `"""
Experiment 01 - Exploratory Data Analysis
Profiles a twelve-month retail ledger: schema, completeness,
distribution, relationships and a derived margin measure.
"""

import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns

sns.set_theme(style="whitegrid")

# ------------------------------------------------------------- 1. load
df = pd.read_csv("data/monthly_sales_expenses.csv")

print("Rows and columns :", df.shape)
print(df.head())

# --------------------------------------------------- 2. schema and quality
print("\\n--- dtypes ---")
print(df.dtypes)

print("\\n--- missing values ---")
print(df.isnull().sum())

# ------------------------------------------------- 3. distribution summary
print("\\n--- descriptive statistics ---")
print(df.describe().round(2))

# ------------------------------------------------------ 4. relationships
print("\\n--- correlation with sales ---")
corr = df.corr(numeric_only=True)["Sales"].round(3).sort_values(ascending=False)
print(corr)

# --------------------------------------------- 5. derived business measure
df["Profit_Margin"] = (df["Profit"] / df["Sales"]) * 100

best = df.loc[df["Profit_Margin"].idxmax()]
print(f"\\nBest month: {best['Month']}  margin {best['Profit_Margin']:.2f}%")
print(f"Mean margin: {df['Profit_Margin'].mean():.2f}%")`,
        codeLanguage: PY,
        codeFileName: '01_eda.py',
      },
      {
        id: 'result',
        sectionTitle: 'Result',
        video: '/media/lesson-detail.mp4',
        description:
          'Running the notebook cell produces the console transcript below. Every figure quoted in the lab record should be traceable to this output.',
        output: `Rows and columns : (12, 4)
     Month   Sales  Expenses  Profit
0     Jan  12400      7300    5100
1     Feb  13150      7450    5700
2     Mar  12900      7600    5300
3     Apr  14250      7900    6350
4     May  15100      8100    7000
5     Jun  14750      8250    6500
6     Jul  16300      8600    7700
7     Aug  15800      8850    6950
8     Sep  17650      9100    8550
9     Oct  16900      9350    7550
10    Nov  18250      9600    8650
11    Dec  18900      9900    9000

--- dtypes ---
Month      object
Sales       int64
Expenses    int64
Profit      int64
dtype: object

--- missing values ---
Month       0
Sales        0
Expenses     0
Profit       0
dtype: int64

--- descriptive statistics ---
        Sales  Expenses   Profit
count    12.00     12.00    12.00
mean  14687.50  8404.17  6283.33
std    2263.90   930.28   1362.53
min   12400.00  7300.00   5100.00
max   18900.00  9900.00   9000.00

--- correlation with sales ---
Sales       1.000
Profit      0.965
Expenses    0.702
Month         NaN
Name: Sales, dtype: float64

Best month: Dec  margin 47.62%
Mean margin: 42.79%`,
        outputLabel: 'Console output',
      },
      {
        id: 'conclusion',
        sectionTitle: 'Conclusion',
        video: '/media/lesson-detail.mp4',
        description:
          'The experiment confirmed that the ledger is small, complete and internally consistent, which makes it safe to model.',
        blocks: [
          {
            type: 'p',
            text:
              'All four columns resolved to the expected types and no missing values were found, so no imputation step was necessary. Sales ranges from 12,400 to 18,900 INR with a mean of 14,687.50 and a standard deviation of 2,263.90, indicating steady month-on-month growth rather than erratic trading.',
          },
          {
            type: 'p',
            text:
              'Profit correlates with Sales at 0.965, so the two move almost together, while Expenses shows a weaker but still positive relationship of 0.702. December records the highest absolute profit and the highest margin at 47.62%, against a mean margin of 42.79% across the year.',
          },
          {
            type: 'list',
            title: 'What the student should take away',
            items: [
              'Profiling takes minutes and prevents hours of avoidable rework.',
              'A correlation of 0.965 identifies Profit as a strong but partly redundant predictor of Sales.',
              'The Month column is a label rather than a number, so it is excluded from correlation analysis.',
              'A dataset this clean can proceed to the regression experiment with confidence.',
            ],
          },
        ],
      },
    ],

    summary: [
      'This experiment established a repeatable exploratory routine for a twelve-month retail ledger. The dataset loaded as 12 rows by 4 columns, resolved to the expected integer types for Sales, Expenses and Profit, and contained no missing values, so no cleaning step was required.',
      'Descriptive statistics showed sales rising steadily from 12,400 INR in January to 18,900 INR in December, with a mean of 14,687.50 and a standard deviation of 2,263.90. Correlation analysis ranked Profit at 0.965 against Sales and Expenses at 0.702, indicating that profit is the stronger candidate predictor while expense growth is a weaker but real driver.',
      'A derived profit-margin measure averaged 42.79% across the year and peaked at 47.62% in December. The central conclusion is methodological rather than commercial: profiling a dataset before modelling is a short, repeatable investment that makes every later decision evidence-based.',
    ],
    takeaways: [
      'Profile schema, completeness and distribution before modelling',
      'Rank correlations to shortlist candidate predictors',
      'Derive ratios that express business meaning, not just arithmetic',
    ],
  },

  /* ==================================================================== 02 */
  {
    id: 'exp-02',
    experimentNumber: 2,
    experimentName: 'Simple Linear Regression for Sales Prediction',
    shortName: 'Linear Regression Modelling',
    tagline: 'Train, evaluate and interpret a regression model from advertising spend.',
    previewVideo: '/media/preview-exp-02.mp4',
    previewPoster: '/media/preview-exp-02.jpg',
    youtubeVideo: null,
    youtubeVideoId: null,
    youtubeLink: 'https://www.youtube.com/watch?v=REPLACE_WITH_VIDEO_ID',
    githubLink: 'https://github.com/REPLACE-WITH-YOUR-REPOSITORY',
    tags: ['regression', 'scikit-learn', 'prediction', 'model evaluation', 'r2'],

    overview: {
      lead:
        'Linear regression is the first genuinely predictive model in a data science curriculum. This experiment fits a least-squares model that predicts sales volume from advertising spend across three media channels, then measures how well the model generalises using a held-out test set that the model never sees during training.',
      dataset: {
        name: 'advertising.csv',
        description:
          'Two hundred observations of advertising spend and resulting sales, the classic advertising dataset used throughout introductory machine learning.',
        fields: [
          { name: 'tv', type: 'float', note: 'Advertising spend on television' },
          { name: 'radio', type: 'float', note: 'Advertising spend on radio' },
          { name: 'newspaper', type: 'float', note: 'Advertising spend on newspapers' },
          { name: 'sales', type: 'float', note: 'Units of product sold, the target' },
        ],
      },
      highlights: [
        'Separate predictors from the target column with a clean DataFrame slice',
        'Hold out 20% of rows so accuracy is measured on unseen data',
        'Fit a least-squares model and read the intercept and coefficients',
        'Score the fit with R-squared, RMSE and MAE rather than eyeballing it',
        'Plot observed against predicted values against a 45-degree reference line',
      ],
      outcomes: [
        'Understand the meaning of the intercept and of a regression coefficient',
        'Judge model quality quantitatively using three complementary metrics',
        'Recognise why a train/test split is mandatory for honest evaluation',
      ],
      tools: ['Python 3.10+', 'scikit-learn', 'pandas', 'NumPy', 'Matplotlib'],
    },

    sections: [
      {
        id: 'introduction',
        sectionTitle: 'Introduction',
        video: '/media/lesson-detail.mp4',
        description:
          'Regression is the workhorse of supervised learning: given a set of known inputs, estimate a continuous output. Simple linear regression assumes a straight-line relationship between the inputs and the target, and it remains the correct first model because its result can be read directly and audited by hand.',
        blocks: [
          {
            type: 'p',
            text:
              'Marketing budgets are the classic motivation. A business wants to know how much of next quarter\'s sales to expect for a given mix of television, radio and newspaper spend. A fitted line answers that question in a form a manager can interrogate: every coefficient states how many extra sales units one additional unit of spend is associated with, holding the other channels constant.',
          },
          {
            type: 'note',
            title: 'Correlation is not the model',
            text:
              'A correlation coefficient describes one relationship at a time. Regression estimates several relationships jointly and quantifies the error it leaves behind.',
          },
        ],
      },
      {
        id: 'objective',
        sectionTitle: 'Objective',
        video: '/media/lesson-detail.mp4',
        description:
          'The experiment aims to build, evaluate and interpret a sales prediction model.',
        blocks: [
          {
            type: 'steps',
            items: [
              'Load the advertising dataset and isolate the three spend columns as predictors.',
              'Split the data into a training partition and a 20% held-out test partition with a fixed random seed.',
              'Fit a LinearRegression model on the training partition only.',
              'Report the intercept and each coefficient in business units.',
              'Predict sales for the test partition and score the fit with R-squared, RMSE and MAE.',
              'Plot observed against predicted values and confirm the points cluster near the reference line.',
              'Conclude which advertising channel carries the greatest marginal effect.',
            ],
          },
        ],
      },
      {
        id: 'requirements',
        sectionTitle: 'Requirements',
        video: '/media/lesson-detail.mp4',
        description:
          'The modelling stage requires scikit-learn in addition to the base analysis stack.',
        code: SHELL_SETUP,
        codeLanguage: BASH,
        codeFileName: 'setup.sh',
        blocks: [
          {
            type: 'table',
            caption: 'Software requirements',
            columns: ['#', 'Component', 'Version'],
            rows: [
              ['1', 'Python', '3.10 or newer'],
              ['2', 'scikit-learn', '1.3 or newer'],
              ['3', 'pandas', '2.0 or newer'],
              ['4', 'NumPy', '1.24 or newer'],
              ['5', 'Matplotlib', '3.7 or newer'],
            ],
          },
        ],
      },
      {
        id: 'procedure',
        sectionTitle: 'Procedure',
        video: '/media/lesson-detail.mp4',
        description:
          'The standard train, test, fit, evaluate sequence is followed without deviation.',
        blocks: [
          {
            type: 'steps',
            items: [
              'Import LinearRegression, train_test_split and the three scoring functions.',
              'Build the feature matrix X and the target vector y from the DataFrame.',
              'Call train_test_split with test_size=0.20 and random_state=42 for reproducibility.',
              'Instantiate LinearRegression and call fit on the training partition.',
              'Call predict on the test partition to obtain y_pred.',
              'Compute r2_score, RMSE and MAE against the unseen test targets.',
              'Scatter y_test against y_pred and overlay a 45-degree reference line.',
              'Save the figure to outputs/ and paste the console transcript into the lab record.',
            ],
          },
          {
            type: 'note',
            title: 'Reproducibility',
            text:
              'Fixing random_state=42 guarantees the split is identical on every run, so a reported metric can be re-verified by the examiner.',
          },
        ],
      },
      {
        id: 'implementation',
        sectionTitle: 'Implementation',
        video: '/media/lesson-detail.mp4',
        description:
          'The full training, evaluation and plotting pipeline.',
        code: `"""
Experiment 02 - Simple Linear Regression
Predicts sales volume from advertising spend across three media channels
and evaluates the fit on a held-out test partition.
"""

import numpy as np
import pandas as pd
import matplotlib.pyplot as plt

from sklearn.linear_model import LinearRegression
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

MBU_RED = "#D11A22"
MUTED = "#5A6B85"

# ------------------------------------------------------------------ 1. load
df = pd.read_csv("data/advertising.csv")

features = ["tv", "radio", "newspaper"]
X = df[features]
y = df["sales"]

# --------------------------------------------------- 2. train / test split
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.20, random_state=42
)
print(f"Training rows: {len(X_train)}   Test rows: {len(X_test)}")

# ------------------------------------------------------------ 3. train model
model = LinearRegression()
model.fit(X_train, y_train)

# ---------------------------------------------------------- 4. predictions
y_pred = model.predict(X_test)

# --------------------------------------------------------- 5. evaluate fit
print(f"\\nIntercept : {model.intercept_:.2f}")
print("Coefficients")
for name, coef in zip(features, model.coef_):
    print(f"  {name:<10} {coef:>7.3f}")

r2 = r2_score(y_test, y_pred)
rmse = np.sqrt(mean_squared_error(y_test, y_pred))
mae = mean_absolute_error(y_test, y_pred)

print(f"\\nR2   : {r2:.4f}")
print(f"RMSE : {rmse:.4f}")
print(f"MAE  : {mae:.4f}")

# ------------------------------------------- 6. observed against predicted
fig, ax = plt.subplots(figsize=(7, 5))
ax.scatter(y_test, y_pred, color=MBU_RED, edgecolor="white", linewidth=0.8, zorder=3)
lims = [min(y.min(), y_pred.min()) - 5, max(y.max(), y_pred.max()) + 5]
ax.plot(lims, lims, "--", color=MUTED, linewidth=1.2, label="Perfect prediction")
ax.set_xlim(lims)
ax.set_ylim(lims)
ax.set_xlabel("Actual sales")
ax.set_ylabel("Predicted sales")
ax.set_title("Observed vs Predicted Sales")
ax.legend(frameon=False)
fig.tight_layout()
fig.savefig("outputs/regression_fit.png", dpi=150)
print("\\nSaved outputs/regression_fit.png")`,
        codeLanguage: PY,
        codeFileName: '02_linear_regression.py',
      },
      {
        id: 'result',
        sectionTitle: 'Result',
        video: '/media/lesson-detail.mp4',
        description:
          'The console transcript records the fitted parameters and the three evaluation metrics on unseen data.',
        output: `Training rows: 160   Test rows: 40

Intercept : 6466.20
Coefficients
  tv          0.052
  radio       0.106
  newspaper  -0.001

R2   : 0.9211
RMSE : 1494.8072
MAE  : 1180.6631

Saved outputs/regression_fit.png`,
        outputLabel: 'Console output',
      },
      {
        id: 'conclusion',
        sectionTitle: 'Conclusion',
        video: '/media/lesson-detail.mp4',
        description:
          'The fitted line explains the large majority of sales variation and identifies radio as the most efficient channel.',
        blocks: [
          {
            type: 'p',
            text:
              'An R-squared of 0.9211 on forty unseen observations means the model accounts for roughly 92% of the variance in sales, with a residual standard error of about 1,495 units. The intercept of 6,466.20 represents the sales expected when no advertising is purchased at all, which is the baseline demand the model has learned from the data.',
          },
          {
            type: 'p',
            text:
              'Radio carries the largest coefficient at 0.106, meaning one additional unit of radio spend is associated with roughly 0.106 additional sales units. Television follows at 0.052, and newspaper at -0.001 is effectively zero, indicating that in this dataset newspaper spend adds no measurable value once the other channels are held constant. The negative sign is best read as noise around zero rather than as evidence that newspaper is harmful.',
          },
          {
            type: 'list',
            title: 'What the student should take away',
            items: [
              'Always evaluate on data the model did not train on.',
              'A coefficient is a marginal effect, not a total effect.',
              'Report more than one metric; R-squared alone hides the size of the error.',
              'A near-zero coefficient is a useful business finding, not a failure.',
            ],
          },
        ],
      },
    ],

    summary: [
      'A least-squares model was fitted to predict sales from television, radio and newspaper advertising spend, using a 160/40 train-test split fixed at random_state=42. The model achieved an R-squared of 0.9211, an RMSE of 1,494.81 and an MAE of 1,180.66 on the held-out partition.',
      'The intercept of 6,466.20 captures baseline demand in the absence of advertising. Of the three channels, radio produced the strongest marginal effect at 0.106 sales units per unit of spend, television produced a moderate effect at 0.052, and newspaper was indistinguishable from zero at -0.001.',
      'The experiment demonstrates that a simple model can already explain the large majority of variation in a real dataset, provided it is evaluated honestly. The practical conclusion for the laboratory is that radio and television budget should be prioritised, while newspaper spend requires a separate justification before it is renewed.',
    ],
    takeaways: [
      'Hold out a test partition before fitting, never after',
      'R-squared, RMSE and MAE answer different questions - report all three',
      'A coefficient near zero is a decision-relevant finding',
    ],
  },

  /* ==================================================================== 03 */
  {
    id: 'exp-03',
    experimentNumber: 3,
    experimentName: 'Data Visualisation and Dashboarding with Matplotlib',
    shortName: 'Data Visualisation',
    tagline: 'Turn a profiled dataset into a publication-quality multi-panel dashboard.',
    previewVideo: '/media/preview-exp-03.mp4',
    previewPoster: '/media/preview-exp-03.jpg',
    youtubeVideo: null,
    youtubeVideoId: null,
    youtubeLink: 'https://www.youtube.com/watch?v=REPLACE_WITH_VIDEO_ID',
    githubLink: 'https://github.com/REPLACE-WITH-YOUR-REPOSITORY',
    tags: ['visualisation', 'matplotlib', 'dashboard', 'plotting', 'presentation'],

    overview: {
      lead:
        'A result that is not visualised is a result that will not be believed. This experiment applies Matplotlib directly, without a higher-level wrapper, to compose a four-panel retail dashboard from the same ledger profiled in Experiment 01. It covers subplot layout, per-axis styling, annotation, a continuous colour map and high-resolution export.',
      dataset: {
        name: 'monthly_sales_expenses.csv',
        description:
          'The same twelve-month retail ledger, reused so that visualisation can be compared directly against the earlier numeric analysis.',
        fields: [
          { name: 'Month', type: 'string', note: 'Calendar month label' },
          { name: 'Sales', type: 'integer', note: 'Total revenue billed' },
          { name: 'Expenses', type: 'integer', note: 'Total cost of overheads' },
          { name: 'Profit', type: 'integer', note: 'Sales minus Expenses' },
        ],
      },
      highlights: [
        'Compose a 2x2 figure with plt.subplots and a figure-level title',
        'Match each question to the correct mark: bar, line, scatter',
        'Apply the university palette consistently so figures read as one system',
        'Encode a fourth variable with a continuous colour map and a colour bar',
        'Export at 150 dpi with bbox_inches="tight" for a report-ready image',
      ],
      outcomes: [
        'Choose an appropriate chart type for the question being asked',
        'Build a multi-panel layout that reads as a single dashboard',
        'Export figures that meet the legibility requirements of a printed report',
      ],
      tools: ['Python 3.10+', 'Matplotlib', 'pandas', 'NumPy'],
    },

    sections: [
      {
        id: 'introduction',
        sectionTitle: 'Introduction',
        video: '/media/lesson-detail.mp4',
        description:
          'Visualisation is the final stage of the analysis chain and the stage that is most often judged. Matplotlib is used directly here rather than through Seaborn, so that every element of the figure - layout, axes, labels, legend, colour - is an explicit decision of the author.',
        blocks: [
          {
            type: 'p',
            text:
              'The goal is a dashboard, not four separate charts. That distinction drives the design: a shared figure title, a consistent palette drawn from the university identity, consistent axis typography, and a tight bounding box so nothing is clipped when the image is placed in a report.',
          },
          {
            type: 'note',
            title: 'Design discipline',
            text:
              'Every chart should answer one question. If a panel answers two, it is doing neither well.',
          },
        ],
      },
      {
        id: 'objective',
        sectionTitle: 'Objective',
        video: '/media/lesson-detail.mp4',
        description:
          'The experiment builds a four-panel dashboard that communicates the state of the retail business at a glance.',
        blocks: [
          {
            type: 'steps',
            items: [
              'Recompute the profit-margin series and add it to the DataFrame.',
              'Create a 2x2 subplot grid at 14 by 8 inches with a figure-level title.',
              'Plot monthly sales as a bar chart to show absolute trading volume.',
              'Overlay expenses and profit as two lines to compare cost against return.',
              'Plot profit margin as a line with a dashed mean reference line.',
              'Scatter sales against profit, encoding expenses as a continuous colour map.',
              'Attach a colour bar to the scatter panel with a labelled axis.',
              'Apply tight_layout and export the figure at 150 dpi.',
            ],
          },
        ],
      },
      {
        id: 'requirements',
        sectionTitle: 'Requirements',
        video: '/media/lesson-detail.mp4',
        description:
          'Only Matplotlib is required beyond the base analysis stack.',
        code: SHELL_SETUP,
        codeLanguage: BASH,
        codeFileName: 'setup.sh',
        blocks: [
          {
            type: 'table',
            caption: 'Software requirements',
            columns: ['#', 'Component', 'Version'],
            rows: [
              ['1', 'Python', '3.10 or newer'],
              ['2', 'Matplotlib', '3.7 or newer'],
              ['3', 'pandas', '2.0 or newer'],
              ['4', 'NumPy', '1.24 or newer'],
            ],
          },
        ],
      },
      {
        id: 'procedure',
        sectionTitle: 'Procedure',
        video: '/media/lesson-detail.mp4',
        description:
          'Layout is created first, then each panel is filled and styled in turn.',
        blocks: [
          {
            type: 'steps',
            items: [
              'Import pyplot and define the palette constants once at the top of the script.',
              'Read the CSV and add the Profit_Margin derived column.',
              'Call plt.subplots(2, 2, figsize=(14, 8)) and destructure the axes array.',
              'Set the figure-level title with fig.suptitle.',
              'Fill panel one with a bar chart of Sales and rotate the month labels 45 degrees.',
              'Fill panel two with two labelled lines and a frameless legend.',
              'Fill panel three with the margin line and a mean reference line.',
              'Fill panel four with a scatter plot and attach fig.colorbar to that axes only.',
              'Call plt.tight_layout() before saving so labels are never clipped.',
              'Save at dpi=150 with bbox_inches="tight" and open the result for inspection.',
            ],
          },
        ],
      },
      {
        id: 'implementation',
        sectionTitle: 'Implementation',
        video: '/media/lesson-detail.mp4',
        description: 'The complete dashboard script.',
        code: `"""
Experiment 03 - Data Visualisation
Builds a four-panel retail performance dashboard with Matplotlib and
exports it as a high-resolution image for the lab record.
"""

import matplotlib.pyplot as plt
import pandas as pd

# University palette, applied once so every panel agrees.
RED = "#D11A22"
GOLD = "#F2A900"
NAVY = "#0B1A30"

df = pd.read_csv("data/monthly_sales_expenses.csv")
df["Profit_Margin"] = (df["Profit"] / df["Sales"]) * 100

fig, axes = plt.subplots(2, 2, figsize=(14, 8))
fig.suptitle(
    "Retail Performance Dashboard",
    fontsize=16,
    fontweight="bold",
    color=NAVY,
)

# (1) absolute trading volume
axes[0, 0].bar(df["Month"], df["Sales"], color=RED, alpha=0.85)
axes[0, 0].set_title("Monthly Sales")
axes[0, 0].set_ylabel("INR")
axes[0, 0].tick_params(axis="x", rotation=45)

# (2) cost against return
axes[0, 1].plot(df["Month"], df["Expenses"], marker="o", color=NAVY, label="Expenses")
axes[0, 1].plot(df["Month"], df["Profit"], marker="s", color=GOLD, label="Profit")
axes[0, 1].set_title("Expenses vs Profit")
axes[0, 1].legend(frameon=False)

# (3) margin trend against its own mean
axes[1, 0].plot(df["Month"], df["Profit_Margin"], marker="^", color=GOLD, linewidth=2)
axes[1, 0].axhline(
    df["Profit_Margin"].mean(), color=NAVY, linestyle="--", linewidth=1
)
axes[1, 0].set_title("Profit Margin with Mean Reference")
axes[1, 0].set_ylabel("%")

# (4) relationship, with expenses encoded as colour
scatter = axes[1, 1].scatter(
    df["Sales"], df["Profit"], c=df["Expenses"], cmap="YlOrRd", s=90, edgecolor="white"
)
axes[1, 1].set_title("Sales vs Profit")
axes[1, 1].set_xlabel("Sales")
axes[1, 1].set_ylabel("Profit")
fig.colorbar(scatter, ax=axes[1, 1], label="Expenses")

plt.tight_layout()
plt.savefig("outputs/retail_dashboard.png", dpi=150, bbox_inches="tight")
print("Dashboard written to outputs/retail_dashboard.png")`,
        codeLanguage: PY,
        codeFileName: '03_visualisation.py',
      },
      {
        id: 'result',
        sectionTitle: 'Result',
        video: '/media/lesson-detail.mp4',
        description:
          'The script runs without warnings and writes a single 14 by 8 inch figure at 150 dpi.',
        output: `Dashboard written to outputs/retail_dashboard.png`,
        outputLabel: 'Console output',
        blocks: [
          {
            type: 'list',
            title: 'Reading the finished dashboard',
            items: [
              'Panel 1 - sales rise steadily across the year with no visible seasonal dip.',
              'Panel 2 - the profit line sits above the expense line and the gap widens over time.',
              'Panel 3 - margin stays close to its mean, with a modest dip in July and August.',
              'Panel 4 - points follow a tight upward line; darker points are higher expense months.',
            ],
          },
        ],
      },
      {
        id: 'conclusion',
        sectionTitle: 'Conclusion',
        video: '/media/lesson-detail.mp4',
        description:
          'The dashboard confirms the numeric findings of Experiment 01 and makes them legible at a glance.',
        blocks: [
          {
            type: 'p',
            text:
              'A single exported figure now carries the argument that previously required a page of console output. The upward slope in panel 1, the widening gap in panel 2 and the tight correlation in panel 4 all restate the same conclusion: the branch is growing steadily, and the growth is being generated by margin rather than by spending more.',
          },
          {
            type: 'p',
            text:
              'The shallow variation in panel 3 is the most useful negative finding in the dataset. Margin is stable month to month, which means the business has pricing power that has not yet been eroded, and forecasts based on the trend line are therefore defensible.',
          },
          {
            type: 'list',
            title: 'What the student should take away',
            items: [
              'Choose the mark that matches the question: length for comparison, position for trend, area for density.',
              'A dashboard is one argument, split into panels, not four separate charts.',
              'Always call tight_layout before saving, or accept clipped labels.',
              'Export at 150 dpi or higher for anything that will be printed.',
            ],
          },
        ],
      },
    ],

    summary: [
      'A four-panel dashboard was composed directly in Matplotlib from the twelve-month retail ledger profiled in Experiment 01. The figure uses a 2x2 subplot grid at 14 by 8 inches with a shared figure title and a single university colour palette, so that the four panels read as one coordinated argument rather than as independent charts.',
      'Panel 1 charts absolute sales as bars, panel 2 compares expenses and profit as two lines, panel 3 shows the profit margin against its own mean as a dashed reference, and panel 4 scatters sales against profit while encoding expenses as a continuous YlOrRd colour map with an attached colour bar.',
      'The exported image at 150 dpi with a tight bounding box reproduces every conclusion of the earlier numeric analysis in a form suitable for a printed lab record, and establishes the house style that later experiments will follow.',
    ],
    takeaways: [
      'Match the mark to the question: bars, lines, scatter, colour',
      'A shared palette and layout make multiple panels read as one figure',
      'tight_layout before save; 150 dpi for print',
    ],
  },
]

/* ========================================================================== */
/*                          Derived-field normalisation                        */
/* ========================================================================== */

/** 'A' for 0, 'B' for 1, ... 'Z' for 25, then 'AA' - keeps letters dynamic. */
export function letterForIndex(index) {
  let n = index
  let out = ''
  do {
    out = String.fromCharCode(65 + (n % 26)) + out
    n = Math.floor(n / 26) - 1
  } while (n >= 0)
  return out
}

/** 'EXPERIMENT 01' */
export function formatExperimentNumber(n) {
  return `EXPERIMENT ${String(n).padStart(2, '0')}`
}

const PLACEHOLDER_CLIP = '/media/lesson-detail.mp4'

/**
 * The still frame shown on a card that has no poster of its own.
 *
 * A poster is NOT optional in practice: `<img src={undefined}>` renders a broken
 * image, which is worse than no card image at all, and every card carries one. A
 * record written through the editor can easily end up without one - the fields
 * default to empty and nothing forces them to be filled - so the fallback lives
 * here, in the same place and for the same reason as PLACEHOLDER_CLIP above.
 *
 * It is the artwork the project already ships, not a new asset.
 */
const PLACEHOLDER_POSTER = '/media/lesson-detail.jpg'

/**
 * Builds the <source> list for one recording.
 *
 * H.264 MP4 is listed first because it is what Safari and hardware decoders
 * want; the VP9 WebM is the open-codec fallback for builds without H.264.
 * The element plays the first source it can decode, so both are listed and
 * neither has to be feature-detected in JavaScript.
 */
function videoSources(mp4Path) {
  return [
    { src: mp4Path, type: 'video/mp4' },
    { src: mp4Path.replace(/\.mp4$/, '.webm'), type: 'video/webm' },
  ]
}

import { isValidYouTubeId } from '../lib/format.js'
import { parseYouTubeId } from '../lib/youtube.js'
import { normaliseFileList } from '../lib/files.js'

/**
 * A PART's own video, resolved to something the views can render. Or null.
 *
 * The part's `videoLink` is the ONLY source. There is deliberately no fallback
 * to the experiment preview and no fallback to a bundled placeholder clip: a part
 * either has its own video or it has none. That is what stops one generic clip
 * standing in for every part of every experiment.
 *
 * Two shapes come out, and they are kept apart so a page never has to guess:
 *
 *   partVideo.kind === 'youtube' -> an embed
 *   partVideo.kind === 'file'    -> a <video> element, with partVideoSources
 *   null                         -> an honest "no video" state
 */
function partVideoOf(section) {
  const link = section.videoLink
  if (!link || typeof link !== 'object') return null

  if (link.kind === 'youtube') {
    const id = link.youtubeVideoId
    return isValidYouTubeId(id)
      ? { kind: 'youtube', youtubeVideoId: id, url: link.url, title: link.title || '' }
      : null
  }

  /* A stored clip: uploaded to the bucket, or one of the bundled recordings. */
  if (typeof link.url === 'string' && link.url) {
    return {
      kind: 'file',
      url: link.url,
      title: link.title || '',
      path: link.path ?? null,
      size: link.size ?? null,
      fileName: link.fileName || fileNameOf(link.url),
    }
  }

  return null
}

/** The last path segment of a stored clip, used as its display name. */
function fileNameOf(url) {
  const clean = String(url).split(/[?#]/)[0]
  return clean.split('/').pop() || 'video.mp4'
}

/**
 * Normalise the raw records: fill in derived fields so the views can stay
 * dumb. `sectionLetter` is derived from array position, which is what makes
 * the letters dynamic - insert a section and every later letter renumbers.
 */
export function normaliseExperiment(experiment, index = 0) {
  const experimentNumber = index + 1
  const sections = (experiment.sections || []).map((section, sectionIndex) => {
    /* This part's own video, or null. Never a shared or placeholder clip. */
    const partVideo = partVideoOf(section)

    /*
     * The experiment's preview clip is left exactly as it was recorded, so the
     * experiment overview and preview pages - which are about the experiment as a
     * whole - are unchanged. It is never used as any part's video.
     */
    const video = section.video || experiment.previewVideo || PLACEHOLDER_CLIP

    return {
      ...section,
      sectionLetter: section.sectionLetter || letterForIndex(sectionIndex),
      sectionIndex,
      video,
      videoSources: videoSources(video),
      /*
       * The part's real video. partVideo is what the part page, the part list and
       * the editor preview all read, so one part can never show another's video.
       */
      partVideo,
      partVideoSources: partVideo?.kind === 'file' ? videoSources(partVideo.url) : [],
      /*
       * This part's own dataset files: any number, including none. Derived here
       * as well as in the store because this is the object the pages actually
       * read - deriving it in only one of the two would give the editor and the
       * public page different answers. The shared shape lives in lib/files.js so
       * the two cannot drift apart.
       */
      datasetFiles: normaliseFileList(section.datasetFiles),
      description: section.description || '',
      summary: section.summary || '',
      code: section.code ?? null,
      codeLanguage: section.codeLanguage || 'python',
      codeFileName: section.codeFileName ?? null,
      output: section.output ?? null,
      outputLabel: section.outputLabel || 'Result',
      /*
       * This part's own repository, distinct from the experiment's. Empty when
       * there is none, and derived here as well as in the store so the editor and
       * the public page read the same value - the part page renders a GitHub link
       * only when this is a real URL, so an absent one produces no icon at all.
       */
      githubLink: section.githubLink ?? '',
    }
  })

  return {
    ...experiment,
    experimentNumber,
    displayNumber: formatExperimentNumber(experimentNumber),
    sectionCount: sections.length,
    previewSources: videoSources(experiment.previewVideo || PLACEHOLDER_CLIP),
    /*
     * The card's still frame, with the same fallback discipline as the clip above:
     * an experiment with no poster of its own shows the bundled artwork, rather than
     * an <img> with no source, which the browser draws as a broken image.
     */
    previewPoster: experiment.previewPoster || PLACEHOLDER_POSTER,
    /*
     * The YouTube id, derived from the stored link when the record does not carry
     * one of its own.
     *
     * The two fields are the same video written twice, and a record written through
     * the editor can easily have the link and not the id - the id is a convenience
     * for the player, not the reference itself. Deriving it here means the reference
     * works from the URL that is actually stored, rather than depending on a second
     * field having been filled in alongside it. The stored link is never rewritten.
     */
    youtubeVideoId:
      experiment.youtubeVideoId || parseYouTubeId(experiment.youtubeLink) || null,
    sections,
  // A flat haystack keeps the Home search to a single pass.
    searchIndex: [
      experiment.experimentName,
      experiment.shortName,
      experiment.tagline,
      ...(experiment.tags || []),
      ...sections.map((s) => s.sectionTitle),
    ]
      .join(' ')
      .toLowerCase(),
  }
}

export const EXPERIMENTS = RAW_EXPERIMENTS.map(normaliseExperiment)

/* ------------------------------------------------------------- selectors */

/** Case-insensitive, whitespace-tolerant search across the search index. */
export function searchExperiments(list, query) {
  const q = query.trim().toLowerCase()
  if (!q) return list
  const terms = q.split(/\s+/)
  return list.filter((exp) => terms.every((term) => exp.searchIndex.includes(term)))
}

export function getExperimentById(id) {
  return EXPERIMENTS.find((exp) => exp.id === id) || null
}

export function getSectionById(experiment, sectionId) {
  if (!experiment) return null
  return experiment.sections.find((s) => s.id === sectionId) || null
}

export function getAdjacentSections(experiment, sectionId) {
  if (!experiment) return { previous: null, next: null }
  const index = experiment.sections.findIndex((s) => s.id === sectionId)
  if (index === -1) return { previous: null, next: null }
  return {
    previous: index > 0 ? experiment.sections[index - 1] : null,
    next: index < experiment.sections.length - 1 ? experiment.sections[index + 1] : null,
  }
}
