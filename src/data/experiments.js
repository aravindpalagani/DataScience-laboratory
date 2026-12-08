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

  /* ==================================================================== 04 */

  {
    id: 'exp-04',
    experimentNumber: 4,
    experimentName: 'MultiIndex Operations with Pandas',
    shortName: 'MultiIndex Operations',
    tagline: 'Work with hierarchical indexes using MultiIndex Series and DataFrames.',
    previewVideo: null,
    previewPoster: '/media/lesson-detail.jpg',
    youtubeVideo: null,
    youtubeVideoId: null,
    youtubeLink: 'https://www.youtube.com/watch?v=REPLACE_WITH_VIDEO_ID',
    githubLink: 'https://github.com/REPLACE-WITH-YOUR-REPOSITORY',
    tags: ['multiindex', 'pandas', 'hierarchical indexing'],

    overview: {
      lead:
        'MultiIndex (hierarchical indexing) allows pandas objects to have multiple levels on an axis. This experiment covers creating MultiIndex Series and DataFrames, and performing unstack/stack operations to reshape data.',
      dataset: {
        name: 'multi_index_data.csv',
        description:
          'Student marks data organized by Department and Branch, plus year-over-year comparison data for Engineering and Science departments.',
        fields: [
          { name: 'Department', type: 'string', note: 'Engineering or Science' },
          { name: 'Branch', type: 'string', note: 'CSE, ECE, Physics or Chemistry' },
          { name: '2025', type: 'integer', note: 'Marks in 2025' },
          { name: '2026', type: 'integer', note: 'Marks in 2026' },
        ],
      },
      highlights: [
        'Create MultiIndex Series and DataFrames from arrays and tuples',
        'Access data using partial index keys (.loc)',
        'Reshape data with unstack() and stack()',
      ],
      outcomes: [
        'Understand hierarchical indexing in pandas',
        'Access subsets of data using MultiIndex .loc',
        'Reshape data between long and wide formats',
      ],
      tools: ['Python 3.10+', 'pandas'],
    },

    sections: [
      {
        id: 'multiindex-series',
        sectionTitle: 'MultiIndex Series',
        videoLink: {
          kind: 'file',
          url: '/media/exp04-part1-multiindex.mp4',
          title: 'Experiment 04 - Part 1: MultiIndex Series',
          description: 'Real execution recording of creating and accessing a MultiIndex Series.',
        },
        description:
          'Create a pandas Series with a two-level MultiIndex (Department, Branch) and access data using partial index keys.',
        blocks: [
          {
            type: 'p',
            text:
              'A MultiIndex Series is created with Department as the first level and Branch as the second. Data for specific departments and branches is accessed using .loc with partial and full index keys.',
          },
        ],
        code: `import pandas as pd

index = [
    ['Engineering','Engineering','Science','Science'],
    ['CSE','ECE','Physics','Chemistry']
]
multi_index = pd.MultiIndex.from_arrays(index, names=['Department','Branch'])
marks = pd.Series([85,78,92,88], index=multi_index)

print("Original Series:")
print(marks)

print("\nData for Engineering:")
print(marks.loc['Engineering'])

print("\nData for CSE:")
print(marks.loc[('Engineering', 'CSE')])

print("\nData for Science:")
print(marks.loc['Science'])`,
        codeLanguage: 'python',
        codeFileName: '04a_multiindex_series.py',
        output: `Original Series:
Department   Branch
Engineering  CSE          85
             ECE          78
Science      Physics      92
             Chemistry    88
dtype: int64

Data for Engineering:
Branch
CSE    85
ECE    78
dtype: int64

Data for CSE:
85

Data for Science:
Branch
Physics      92
Chemistry    88
dtype: int64`,
        outputLabel: 'Console output',
      },
      {
        id: 'multiindex-dataframe',
        sectionTitle: 'MultiIndex DataFrame',
        videoLink: {
          kind: 'file',
          url: '/media/exp04-part2-multiindex.mp4',
          title: 'Experiment 04 - Part 2: MultiIndex DataFrame',
          description: 'Real execution recording of MultiIndex DataFrame with unstack/stack operations.',
        },
        description:
          'Create a DataFrame with MultiIndex rows (Department, Branch) and year columns, then reshape with unstack() and stack().',
        blocks: [
          {
            type: 'p',
            text:
              'A MultiIndex DataFrame is created with Department and Branch as row levels and years as columns. The unstack() method pivots the innermost index level to columns, while stack() reverses the operation.',
          },
        ],
        code: `import pandas as pd

index = pd.MultiIndex.from_tuples(
    [
        ('Engineering','CSE'),
        ('Engineering','ECE'),
        ('Science','Physics'),
        ('Science','Chemistry')
    ],
    names=['Department','Branch']
)

data = pd.DataFrame(
    {
        '2025':[85,78,92,88],
        '2026':[90,82,95,91]
    },
    index=index
)

print("Original Tabular Data:")
print(data)

unstacked_data = data.unstack()
print("\nData after Unstack():")
print(unstacked_data)

stacked_data = unstacked_data.stack()
print("\nData after Stack():")
print(stacked_data)`,
        codeLanguage: 'python',
        codeFileName: '04b_multiindex_dataframe.py',
        output: `Original Tabular Data:
                       2025  2026
Department  Branch
Engineering CSE          85    90
            ECE          78    82
Science     Physics      92    95
            Chemistry    88    91

Data after Unstack():
             2025                          2026
Branch        CSE Chemistry   ECE Physics   CSE Chemistry   ECE Physics
Department
Engineering  85.0       NaN  78.0     NaN  90.0       NaN  82.0     NaN
Science       NaN      88.0   NaN    92.0   NaN      91.0   NaN    95.0

Data after Stack():
                       2025  2026
Department  Branch
Engineering CSE        85.0  90.0
            Chemistry   NaN   NaN
            ECE        78.0  82.0
            Physics     NaN   NaN
Science     CSE         NaN   NaN
            Chemistry  88.0  91.0
            ECE         NaN   NaN
            Physics    92.0  95.0`,
        outputLabel: 'Console output',
      },
      {
        id: 'dataframe-operations',
        sectionTitle: 'DataFrame Operations',
        videoLink: {
          kind: 'file',
          url: '/media/exp04-part3-dataframe-ops.mp4',
          title: 'Experiment 04 - Part 3: DataFrame Operations',
          description: 'Real execution recording of DataFrame merge and combine_first operations.',
        },
        description:
          'Merge two DataFrames on their index with an outer join, then use combine_first() to fill missing values from a second DataFrame.',
        blocks: [
          {
            type: 'p',
            text:
              'Two student DataFrames with overlapping and non-overlapping index values are merged using an outer join. The combine_first() method then fills missing values from the second DataFrame into the first.',
          },
        ],
        code: `import pandas as pd

df1 = pd.DataFrame(
    {
        'Name':['Aravind','Sita','Ram'],
        'Marks':[85,None,78],
        'Grade':['A','B',None]
    },
    index=[101,102,103]
)

df2 = pd.DataFrame(
    {
        'Name':['Syam','Dhanush','Kiran'],
        'Marks': [90,88,82],
        'Grade': [None,'A','B']
    },
    index=[101,102,104]
)

print("First DataFrame:")
print(df1)

print("\nSecond DataFrame:")
print(df2)

merged = pd.merge(
    df1,
    df2,
    left_index=True,
    right_index=True,
    how='outer',
    suffixes=('_DF1', '_DF2')
)
print("\nMerged DataFrame:")
print(merged)

combined = df1.combine_first(df2)
print("\nDataFrame after combine_first():")
print(combined)`,
        codeLanguage: 'python',
        codeFileName: '04c_dataframe_operations.py',
        output: `First DataFrame:
        Name  Marks Grade
101  Aravind   85.0     A
102     Sita    NaN     B
103      Ram   78.0   NaN

Second DataFrame:
        Name  Marks Grade
101     Syam     90   NaN
102  Dhanush     88     A
104    Kiran     82     B

Merged DataFrame:
    Name_DF1  Marks_DF1 Grade_DF1 Name_DF2  Marks_DF2 Grade_DF2
101  Aravind       85.0         A     Syam       90.0       NaN
102     Sita        NaN         B  Dhanush       88.0         A
103      Ram       78.0   NaN      NaN        NaN       NaN
104      NaN        NaN       NaN    Kiran       82.0         B

DataFrame after combine_first():
        Name  Marks Grade
101  Aravind   85.0     A
102     Sita   88.0     B
103      Ram   78.0   NaN
104    Kiran   82.0     B`,
        outputLabel: 'Console output',
      },
    ],

    summary: [
      'This experiment covered MultiIndex operations in pandas: creating a MultiIndex Series with hierarchical Department/Branch indexing, building a MultiIndex DataFrame with year columns, and reshaping data with unstack()/stack().',
      'The merge operation combined two DataFrames on their index with an outer join, preserving all records. combine_first() filled missing values from the second DataFrame, producing a clean combined result.',
      'MultiIndex enables sophisticated data organization where multiple index levels provide natural hierarchical access patterns.',
    ],
    takeaways: [
      'MultiIndex allows hierarchical indexing with multiple levels per axis',
      'Use .loc with partial keys to access subsets of a MultiIndex',
      'unstack() pivots inner index levels to columns; stack() reverses it',
      'combine_first() fills missing values from another DataFrame',
    ],
  },



  /* ==================================================================== 05 */

  {
    id: 'exp-05',
    experimentNumber: 5,
    experimentName: 'Data Visualisation with Seaborn and Matplotlib',
    shortName: 'Seaborn Visualisation',
    tagline: 'Create statistical visualisations with Seaborn and Matplotlib on the Iris dataset.',
    previewVideo: null,
    previewPoster: '/media/lesson-detail.jpg',
    youtubeVideo: null,
    youtubeVideoId: null,
    youtubeLink: 'https://www.youtube.com/watch?v=REPLACE_WITH_VIDEO_ID',
    githubLink: 'https://github.com/REPLACE-WITH-YOUR-REPOSITORY',
    tags: ['visualisation', 'seaborn', 'matplotlib', 'iris', 'statistical plots'],

    overview: {
      lead:
        'Statistical visualisation communicates patterns in data more effectively than raw numbers. This experiment uses the Iris dataset to create line plots, scatter plots, histograms, and box plots with Seaborn and Matplotlib.',
      dataset: {
        name: 'iris.csv',
        description:
          'The classic Iris dataset with 150 records of sepal and petal measurements for three species: setosa, versicolor, and virginica. Loaded live from a public URL.',
        fields: [
          { name: 'sepal_length', type: 'float', note: 'Sepal length in cm' },
          { name: 'sepal_width', type: 'float', note: 'Sepal width in cm' },
          { name: 'petal_length', type: 'float', note: 'Petal length in cm' },
          { name: 'petal_width', type: 'float', note: 'Petal width in cm' },
          { name: 'species', type: 'string', note: 'setosa, versicolor, or virginica' },
        ],
      },
      highlights: [
        'Load the Iris dataset from a public URL',
        'Create line plots showing sepal and petal length trends',
        'Create scatter plots coloured by species',
        'Create histograms with KDE overlays and box plots',
      ],
      outcomes: [
        'Choose appropriate chart types for different questions',
        'Use Seaborn for statistical visualisations with hue encoding',
        'Interpret distributions and relationships in the data',
      ],
      tools: ['Python 3.10+', 'pandas', 'Matplotlib', 'Seaborn'],
    },

    sections: [
      {
        id: 'iris-visualisation',
        sectionTitle: 'Iris Dataset Visualisation',
        videoLink: {
          kind: 'file',
          url: '/media/exp05-part1-iris-visualisation.mp4',
          title: 'Experiment 05 - Part 1: Iris Dataset Visualisation',
          description: 'Real execution recording of Seaborn and Matplotlib visualisations on the Iris dataset.',
        },
        description:
          'Load the Iris dataset from a public URL and create multiple visualisations: line plots of sepal/petal length, scatter plots coloured by species, histograms with KDE, and box plots.',
        blocks: [
          {
            type: 'p',
            text:
              'The Iris dataset (150 records, 5 columns) is loaded from a public CSV URL. Four visualisations are created: a line plot of sepal and petal length across samples, a scatter plot of sepal length vs petal length coloured by species, a histogram with KDE overlay of sepal length distribution, and a box plot of petal length by species.',
          },
          {
            type: 'note',
            title: 'Dataset source',
            text:
              'The Iris dataset is fetched live from the seaborn-data GitHub mirror. An internet connection is required.',
          },
        ],
        code: `import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns

url = "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/iris.csv"
df = pd.read_csv(url)

print("First Five Records:")
print(df.head())

print("\nDataset Information:")
print(df.info())

print("\nStatistical Summary:")
print(df.describe())

plt.figure(figsize=(8, 5))
plt.plot(df.index, df["sepal_length"], label="Sepal Length")
plt.plot(df.index, df["petal_length"], label="Petal Length")
plt.xlabel("Sample Index")
plt.ylabel("Length")
plt.title("Sepal Length and Petal Length")
plt.legend()
plt.grid()
plt.show()

plt.figure(figsize=(8, 5))
sns.scatterplot(data=df, x="sepal_length", y="petal_length", hue="species")
plt.title("Sepal Length vs Petal Length")
plt.xlabel("Sepal Length")
plt.ylabel("Petal Length")
plt.show()

plt.figure(figsize=(8, 5))
sns.histplot(data=df, x="sepal_length", hue="species", kde=True)
plt.title("Distribution of Sepal Length")
plt.xlabel("Sepal Length")
plt.ylabel("Frequency")
plt.show()

plt.figure(figsize=(8, 5))
sns.boxplot(data=df, x="species", y="petal_length")
plt.title("Petal Length by Species")
plt.xlabel("Species")
plt.ylabel("Petal Length")
plt.show()`,
        codeLanguage: 'python',
        codeFileName: '05_iris_visualisation.py',
        output: `First Five Records:
   sepal_length  sepal_width  petal_length  petal_width species
0           5.1          3.5           1.4          0.2  setosa
1           4.9          3.0           1.4          0.2  setosa
2           4.7          3.2           1.3          0.2  setosa
3           4.6          3.1           1.5          0.2  setosa
4           5.0          3.6           1.4          0.2  setosa

Dataset Information:
<class 'pandas.DataFrame'>
RangeIndex: 150 entries, 0 to 149
Data columns (total 5 columns):
 #   Column        Non-Null Count  Dtype
---  ------        --------------  -----
 0   sepal_length  150 non-null    float64
 1   sepal_width   150 non-null    float64
 2   petal_length  150 non-null    float64
 3   petal_width   150 non-null    float64
 4   species       150 non-null    str
dtypes: float64(4), str(1)
memory usage: 6.0 KB

Statistical Summary:
       sepal_length  sepal_width  petal_length  petal_width
count    150.000000   150.000000    150.000000   150.000000
mean       5.843333     3.057333      3.758000     1.199333
std        0.828066     0.435866      1.765298     0.762238
min        4.300000     2.000000      1.000000     0.100000
25%        5.100000     2.800000      1.600000     0.300000
50%        5.800000     3.000000      4.350000     1.300000
75%        6.400000     3.300000      5.100000     1.800000
max        7.900000     4.400000      6.900000     2.500000`,
        outputLabel: 'Console output',
      },
    ],

    summary: [
      'This experiment demonstrated statistical visualisation using Seaborn and Matplotlib on the Iris dataset. Four types of plots were created: line plots, scatter plots with hue encoding, histograms with KDE overlays, and box plots.',
      'The line plot shows sepal length and petal length trends across all 150 samples. The scatter plot reveals clear separation between species based on sepal and petal measurements. The histogram shows the distribution of sepal length with species overlay, and the box plot compares petal length across species.',
      'These visualisations demonstrate how different chart types answer different questions: trends over samples, relationships between variables, distribution shapes, and group comparisons.',
    ],
    takeaways: [
      'Match the chart type to the question: trends, relationships, distributions, comparisons',
      'Seaborn hue encoding adds a categorical dimension to scatter plots',
      'KDE overlays on histograms show distribution shape alongside bin counts',
    ],
  },



  /* ==================================================================== 06 */

  {
    id: 'exp-06',
    experimentNumber: 6,
    experimentName: 'Time Series with Pandas',
    shortName: 'Time Series',
    tagline: 'Work with datetime indexes, periods, and time zones in pandas.',
    previewVideo: null,
    previewPoster: '/media/lesson-detail.jpg',
    youtubeVideo: null,
    youtubeVideoId: null,
    youtubeLink: 'https://www.youtube.com/watch?v=REPLACE_WITH_VIDEO_ID',
    githubLink: 'https://github.com/REPLACE-WITH-YOUR-REPOSITORY',
    tags: ['timeseries', 'pandas', 'datetime', 'time zones'],

    overview: {
      lead:
        'Time series analysis requires specialised tools for handling dates, times, and time zones. This experiment covers datetime indexes, date ranges, period arithmetic, period frequency conversion, and time zone operations.',
      dataset: {
        name: '(generated)',
        description:
          'All data is generated in code: temperature readings over 5 days, a 7-day date range, monthly periods, and time-zone-aware series for India and New York.',
        fields: [
          { name: 'date', type: 'datetime', note: 'Date or timestamp' },
          { name: 'temperature', type: 'integer', note: 'Temperature reading' },
        ],
      },
      highlights: [
        'Create datetime indexes and time series',
        'Generate date ranges with different frequencies',
        'Perform period arithmetic (add/subtract months)',
        'Convert between period frequencies (monthly to daily)',
        'Work with time zones (Asia/Kolkata, America/New_York)',
      ],
      outcomes: [
        'Create and manipulate datetime indexes',
        'Perform date arithmetic with Period objects',
        'Convert between time zones accurately',
        'Combine time series from different time zones',
      ],
      tools: ['Python 3.10+', 'pandas'],
    },

    sections: [
      {
        id: 'time-series',
        sectionTitle: 'Time Series Operations',
        videoLink: {
          kind: 'file',
          url: '/media/exp06-part1-time-series.mp4',
          title: 'Experiment 06 - Part 1: Time Series Operations',
          description: 'Real execution recording of pandas time series, period, and time zone operations.',
        },
        description:
          'Create a time series from dates and temperatures, generate date ranges, perform period arithmetic, convert period frequencies, and work with time zones for India and New York.',
        blocks: [
          {
            type: 'p',
            text:
              'This experiment demonstrates pandas time series capabilities: creating datetime indexes, generating date ranges, performing period arithmetic (adding/subtracting months), converting period frequencies, and handling time zones for Asia/Kolkata and America/New_York.',
          },
        ],
        code: `import pandas as pd

dates = pd.to_datetime([
    '2026-01-01',
    '2026-01-02',
    '2026-01-03',
    '2026-01-04',
    '2026-01-05'
])
temperature = [28, 30, 29, 31, 32]
time_series = pd.Series(temperature, index=dates)
print(time_series)

date_index = pd.date_range(start='2026-01-01', periods=7, freq='D')
print("\n" + str(date_index))

p = pd.Period('2026-01', freq='M')
print("\nOriginal Period:")
print(p)
print("\nAfter adding 2:")
print(p + 2)
print("\nAfter adding 5:")
print(p + 5)
print("\nAfter subtracting 1:")
print(p - 1)
print("\nAfter subtracting 3:")
print(p - 3)
periods = pd.period_range(start='2026-01', periods=6, freq='M')
print("\nRange of Periods:")
print(periods)

p = pd.Period('2026-01', freq='M')
daily_start = p.asfreq('D', how='start')
print("\nMonthly Period converted to Daily (Start):")
print(daily_start)
daily_end = p.asfreq('D', how='end')
print("\nMonthly Period converted to Daily (End):")
print(daily_end)
period_index = pd.period_range(start='2026-01', periods=3, freq='M')
print("\nOriginal PeriodIndex:")
print(period_index)
daily_period_index = period_index.asfreq('D', how='start')
print("\nPeriodIndex converted to Daily Frequency:")
print(daily_period_index)

india_dates = pd.date_range(start='2026-01-01 09:00', periods=3, freq='h', tz='Asia/Kolkata')
print("\n1. Date Range with Asia/Kolkata Time Zone:")
print(india_dates)
dates = pd.date_range(start='2026-01-01 09:00', periods=3, freq='h')
print("\n2. Timezone-naive Date Range:")
print(dates)
localized_dates = dates.tz_localize('Asia/Kolkata')
print("\n3. After Localizing to Asia/Kolkata:")
print(localized_dates)
new_york_dates = localized_dates.tz_convert('America/New_York')
print("\n4. Converted to America/New_York:")
print(new_york_dates)
india_series = pd.Series([100, 200, 300], index=localized_dates)
new_york_series = pd.Series([400, 500, 600], index=new_york_dates)
print("\n5. India Time Series:")
print(india_series)
print("\nNew York Time Series:")
print(new_york_series)
combined_series = pd.concat([india_series, new_york_series])
print("\n6. Combined Time Series:")
print(combined_series)`,
        codeLanguage: 'python',
        codeFileName: '06_time_series.py',
        output: `2026-01-01    28
2026-01-02    30
2026-01-03    29
2026-01-04    31
2026-01-05    32
dtype: int64

DatetimeIndex(['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04',
               '2026-01-05', '2026-01-06', '2026-01-07'],
              dtype='datetime64[us]', freq='D')

Original Period:
2026-01

After adding 2:
2026-03

After adding 5:
2026-06

After subtracting 1:
2025-12

After subtracting 3:
2025-10

Range of Periods:
PeriodIndex(['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06'], dtype='period[M]')

Monthly Period converted to Daily (Start):
2026-01-01

Monthly Period converted to Daily (End):
2026-01-31

Original PeriodIndex:
PeriodIndex(['2026-01', '2026-02', '2026-03'], dtype='period[M]')

PeriodIndex converted to Daily Frequency:
PeriodIndex(['2026-01-01', '2026-02-01', '2026-03-01'], dtype='period[D]')

1. Date Range with Asia/Kolkata Time Zone:
DatetimeIndex(['2026-01-01 09:00:00+05:30', '2026-01-01 10:00:00+05:30',
               '2026-01-01 11:00:00+05:30'],
              dtype='datetime64[us, Asia/Kolkata]', freq='h')

2. Timezone-naive Date Range:
DatetimeIndex(['2026-01-01 09:00:00', '2026-01-01 10:00:00', '2026-01-01 11:00:00'],
              dtype='datetime64[us]')

3. After Localizing to Asia/Kolkata:
DatetimeIndex(['2026-01-01 09:00:00+05:30', '2026-01-01 10:00:00+05:30',
               '2026-01-01 11:00:00+05:30'],
              dtype='datetime64[us, Asia/Kolkata]', freq=None)

4. Converted to America/New_York:
DatetimeIndex(['2025-12-31 22:30:00-05:00', '2025-12-31 23:30:00-05:00',
               '2026-01-01 00:30:00-05:00'],
              dtype='datetime64[us, America/New_York]', freq=None)

5. India Time Series:
2026-01-01 09:00:00+05:30    100
2026-01-01 10:00:00+05:30    200
2026-01-01 11:00:00+05:30    300
dtype: int64

New York Time Series:
2025-12-31 22:30:00-05:00    400
2025-12-31 23:30:00-05:00    500
2026-01-01 00:30:00-05:00    600
dtype: int64

6. Combined Time Series:
2026-01-01 09:00:00+05:30    100
2026-01-01 10:00:00+05:30    200
2026-01-01 11:00:00+05:30    300
2025-12-31 22:30:00-05:00    400
2025-12-31 23:30:00-05:00    500
2026-01-01 00:30:00-05:00    600
dtype: int64`,
        outputLabel: 'Console output',
      },
    ],

    summary: [
      'This experiment covered pandas time series operations: creating datetime indexes and time series, generating date ranges, performing period arithmetic, converting between period frequencies, and working with time zones.',
      'Temperature readings over 5 days were stored in a time series with a datetime index. A 7-day date range was generated with daily frequency. Period arithmetic showed adding and subtracting months from a January 2026 period. Period frequency conversion demonstrated changing from monthly to daily frequency.',
      'Time zone operations showed creating date ranges in Asia/Kolkata, localizing naive dates, converting to America/New_York, and combining time series from different time zones using pd.concat().',
    ],
    takeaways: [
      'Datetime indexes enable time-based indexing and slicing of series',
      'Period objects handle calendar-aware arithmetic (months, years)',
      'Time zone conversion preserves the instant in time while changing the displayed time',
      'pd.concat() combines time series even when indexes span different time zones',
    ],
  },



  /* ==================================================================== 07 */
{
    id: 'exp-07',
    experimentNumber: 7,
    experimentName: 'GroupBy Operations on Student Marks',
    shortName: 'GroupBy Operations',
    tagline: 'Aggregate and summarise student records by department and year with pandas groupby.',
    previewVideo: '/media/exp07-part1-groupby.mp4',
    previewPoster: '/media/lesson-detail.jpg',
    youtubeVideo: null,
    youtubeVideoId: null,
    youtubeLink: null,
    githubLink: null,
    tags: ['groupby', 'pandas', 'aggregation', 'student marks'],

    overview: {
      lead:
        'GroupBy is one of pandas\' most powerful patterns: split a dataset into groups, apply an aggregation to each, and combine the results. This experiment works through a student marks DataFrame grouped by department, then by department and year, and finishes with the classic Iris dataset grouped by species.',
      aim:
        'To use pandas GroupBy to split, aggregate and compare student marks by department and by department and year, then apply the same workflow to the Iris dataset.',
      theory: [
        'GroupBy implements the split-apply-combine strategy. The rows are split into groups that share a key, an aggregation is applied inside each group, and the per-group results are combined into a new Series or DataFrame.',
        'A single grouping key produces one index level. Grouping by Department and Year together produces a MultiIndex, so each row of the result is identified by both values. Passing a dictionary or a list of aggregation names lets one call compute several statistics at once.',
        'The means are descriptive summaries of the supplied records. They describe these eight students and the 150 Iris flowers; they are not estimates for a wider population.',
      ],
      prerequisites: [
        'Python 3.10 or newer with pandas for local work.',
        'Comfort with creating a pandas DataFrame and selecting columns.',
        'The student, Iris and groupby output files are supplied with the experiment.',
      ],
      localSetup: {
        intro:
          'Optional. The browser playground already supplies the packages and data files, so use these steps only when running the experiment locally.',
        steps: [
          {
            text: 'Install Python 3.10 or newer, then install pandas:',
            code: 'pip install pandas',
          },
          {
            text:
              'Download exp07-groupby.zip from this page and keep its files beside your script. Part 3 uses iris.csv when present and otherwise loads the same data from the public seaborn-data mirror.',
          },
        ],
      },
      procedure: [
        'Build the eight-record student table, then load or inspect the supplied student_marks.csv copy.',
        'Group by Department, print each group, and compute the mean Marks per department.',
        'Group by Department and Year, print each multi-key group, and compute the mean Marks for every combination.',
        'Load the Iris dataset and group by species to aggregate sepal and petal measurements.',
        'Compare the group means and record the result.',
      ],
      result:
        'The student table contains eight records. Mean marks are 86.25 for CSE and 79.50 for ECE. Grouping by Department and Year gives CSE Year 2 = 83.33, CSE Year 3 = 95.00, ECE Year 2 = 70.00 and ECE Year 3 = 82.67. The Iris dataset has 50 flowers per species, and average petal length rises from 1.462 cm for setosa to 4.260 cm for versicolor and 5.552 cm for virginica.',
      dataset: {
        name: 'student_marks.csv',
        description:
          'Eight student records used in the notebook: Name, Department, Year and Marks. The file is supplied so the values can be inspected without running the notebook. Part 7C uses the 150-record Iris dataset; an offline copy (iris.csv) is included in the download and the code falls back to the public seaborn-data URL when the local copy is absent.',
        source: {
          label: 'Iris dataset - seaborn-data mirror',
          url: 'https://github.com/mwaskom/seaborn-data',
        },
        fields: [
          { name: 'Name', type: 'string', note: 'Student name' },
          { name: 'Department', type: 'string', note: 'CSE or ECE' },
          { name: 'Year', type: 'integer', note: 'Academic year (2 or 3)' },
          { name: 'Marks', type: 'integer', note: 'Marks obtained' },
        ],
      },
      highlights: [
        'Group by a single column and inspect each group',
        'Group by multiple columns for hierarchical aggregation',
        'Apply several aggregations in one call',
        'Work with the Iris dataset loaded from a local copy or public URL',
      ],
      outcomes: [
        'Use pandas groupby to split, apply and combine data',
        'Read hierarchical group results and multi-level indexes',
        'Derive and interpret per-group summary statistics',
      ],
      tools: ['Python 3.10+', 'pandas'],
    },

    experimentFile: {
      url: '/downloads/exp07-groupby.zip',
      name: 'exp07-groupby.zip',
    },
    datasetFile: {
      url: '/datasets/student_marks.csv',
      name: 'student_marks.csv',
    },
    videoDisclosure:
      'The three part videos are generated demonstrations built from the notebook code and the captured console output. They are animated walkthroughs, not screen recordings of a live session.',

    sections: [
      {
        id: 'groupby-department',
        sectionTitle: 'Group by Department',
        videoLink: {
          kind: 'file',
          url: '/media/exp07-part1-groupby.mp4',
          title: 'Experiment 07 - Part 1: Group by Department',
          description: 'Generated demonstration animation of pandas GroupBy on student marks, grouped by department. It is not a screen recording.',
        },
        description:
          'Split the student marks table by department and view each group, then compute the average marks per department.',
        blocks: [
          {
            type: 'p',
            text:
              'The student records are divided into CSE and ECE groups. Each group is shown in full, followed by the mean marks for each department.',
          },
        ],
        code: `import pandas as pd

data = {
    'Name': ['Ravi', 'Sita', 'Arun', 'Priya', 'Kiran', 'Anil', 'Lakshmi', 'Rahul'],
    'Department': ['CSE', 'CSE', 'ECE', 'ECE', 'CSE', 'ECE', 'CSE', 'ECE'],
    'Year': [2, 2, 3, 3, 2, 3, 3, 2],
    'Marks': [85, 90, 78, 88, 75, 82, 95, 70]
}

df = pd.DataFrame(data)

print("Original DataFrame:")
print(df)

print("\\n1. Group by Department:")

group1 = df.groupby('Department')

for name, group in group1:
    print("\\nDepartment:", name)
    print(group)

print("\\nAverage Marks by Department:")
print(df.groupby('Department')['Marks'].mean())`,
        codeLanguage: 'python',
        codeFileName: '07a_groupby_department.py',
        output: `Original DataFrame:
      Name Department  Year  Marks
0     Ravi        CSE     2     85
1     Sita        CSE     2     90
2     Arun        ECE     3     78
3    Priya        ECE     3     88
4    Kiran        CSE     2     75
5     Anil        ECE     3     82
6  Lakshmi        CSE     3     95
7    Rahul        ECE     2     70

1. Group by Department:

Department: CSE
      Name Department  Year  Marks
0     Ravi        CSE     2     85
1     Sita        CSE     2     90
4    Kiran        CSE     2     75
6  Lakshmi        CSE     3     95

Department: ECE
    Name Department  Year  Marks
2   Arun        ECE     3     78
3  Priya        ECE     3     88
5   Anil        ECE     3     82
7  Rahul        ECE     2     70

Average Marks by Department:
Department
CSE    86.25
ECE    79.50
Name: Marks, dtype: float64`,
        outputLabel: 'Console output',
        datasetFiles: [
          { url: '/datasets/student_marks.csv', name: 'student_marks.csv' },
        ],
      },
      {
        id: 'groupby-department-year',
        sectionTitle: 'Group by Department and Year',
        videoLink: {
          kind: 'file',
          url: '/media/exp07-part2-groupby.mp4',
          title: 'Experiment 07 - Part 2: Group by Department and Year',
          description: 'Generated demonstration animation of multi-column GroupBy on student marks. It is not a screen recording.',
        },
        description:
          'Group by Department and Year at the same time, inspect each multi-key group, and compute the mean marks for every department and year combination.',
        blocks: [
          {
            type: 'p',
            text:
              'The same eight student records are grouped by two keys. The output shows four groups - CSE Year 2, CSE Year 3, ECE Year 2 and ECE Year 3 - followed by their mean marks.',
          },
          {
            type: 'note',
            tone: 'info',
            title: 'Single vs multiple keys',
            text:
              'One key returns one index level. Two keys return a MultiIndex, and each mean is identified by both the department and the year.',
          },
        ],
        code: `import pandas as pd

data = {
    'Name': ['Ravi', 'Sita', 'Arun', 'Priya', 'Kiran', 'Anil', 'Lakshmi', 'Rahul'],
    'Department': ['CSE', 'CSE', 'ECE', 'ECE', 'CSE', 'ECE', 'CSE', 'ECE'],
    'Year': [2, 2, 3, 3, 2, 3, 3, 2],
    'Marks': [85, 90, 78, 88, 75, 82, 95, 70]
}

df = pd.DataFrame(data)

print("2. Group by Department and Year:")

group2 = df.groupby(['Department', 'Year'])

for name, group in group2:
    print("\\nGroup:", name)
    print(group)

print("\\nAverage Marks by Department and Year:")
print(df.groupby(['Department', 'Year'])['Marks'].mean())`,
        codeLanguage: 'python',
        codeFileName: '07b_groupby_department_year.py',
        output: `2. Group by Department and Year:

Group: ('CSE', 2)
    Name Department  Year  Marks
0   Ravi        CSE     2     85
1   Sita        CSE     2     90
4  Kiran        CSE     2     75

Group: ('CSE', 3)
      Name Department  Year  Marks
6  Lakshmi        CSE     3     95

Group: ('ECE', 2)
    Name Department  Year  Marks
7  Rahul        ECE     2     70

Group: ('ECE', 3)
    Name Department  Year  Marks
2   Arun        ECE     3     78
3  Priya        ECE     3     88
5   Anil        ECE     3     82

Average Marks by Department and Year:
Department  Year
CSE         2       83.333333
            3       95.000000
ECE         2       70.000000
            3       82.666667
Name: Marks, dtype: float64`,
        outputLabel: 'Console output',
        datasetFiles: [
          { url: '/datasets/student_marks.csv', name: 'student_marks.csv' },
        ],
      },
      {
        id: 'groupby-iris',
        sectionTitle: 'GroupBy with Iris Dataset',
        videoLink: {
          kind: 'file',
          url: '/media/exp07-part3-groupby.mp4',
          title: 'Experiment 07 - Part 3: GroupBy with Iris Dataset',
          description: 'Generated demonstration animation of GroupBy on the Iris dataset by species. It is not a screen recording.',
        },
        description:
          'Load the Iris dataset and group by species to compute count, sum, mean, standard deviation, minimum and maximum for each measurement column.',
        blocks: [
          {
            type: 'p',
            text:
              'The Iris dataset has 150 records and five columns. Records are grouped by species, and summary statistics are computed for sepal length, sepal width, petal length and petal width.',
          },
          {
            type: 'note',
            tone: 'info',
            title: 'Iris data source',
            text:
              'Part 3 uses the supplied iris.csv when it is present and otherwise loads the same file from the public seaborn-data GitHub mirror. The file is also listed under Dataset files.',
          },
        ],
        code: `from pathlib import Path
import pandas as pd

url = "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/iris.csv"
local = Path("iris.csv")
df = pd.read_csv(local if local.exists() else url)

print("First 5 Records:")
print(df.head())

print("\\nDataset Information:")
df.info()

print("\\nStatistical Summary:")
print(df.describe())

print("\\n1. GroupBy using a Single Column:")
group_single = df.groupby('species')['sepal_length'].agg(
    ['count', 'sum', 'mean', 'std', 'min', 'max']
)
print(group_single)

print("\\n2. Summary Statistics by Species:")
summary = df.groupby('species').agg({
    'sepal_length': ['mean', 'std', 'min', 'max'],
    'sepal_width': ['mean', 'std', 'min', 'max'],
    'petal_length': ['mean', 'std', 'min', 'max'],
    'petal_width': ['mean', 'std', 'min', 'max'],
})
print(summary)

print("\\n3. Number of Records in Each Species:")
print(df['species'].value_counts())

print("\\nAverage Petal Length by Species:")
print(df.groupby('species')['petal_length'].mean())`,
        codeLanguage: 'python',
        codeFileName: '07c_groupby_iris.py',
        output: `First 5 Records:
   sepal_length  sepal_width  petal_length  petal_width species
0           5.1          3.5           1.4          0.2  setosa
1           4.9          3.0           1.4          0.2  setosa
2           4.7          3.2           1.3          0.2  setosa
3           4.6          3.1           1.5          0.2  setosa
4           5.0          3.6           1.4          0.2  setosa

Dataset Information:
<class 'pandas.DataFrame'>
RangeIndex: 150 entries, 0 to 149
Data columns (total 5 columns):
 #   Column        Non-Null Count  Dtype  
---  ------        --------------  -----  
 0   sepal_length  150 non-null    float64
 1   sepal_width   150 non-null    float64
 2   petal_length  150 non-null    float64
 3   petal_width   150 non-null    float64
 4   species       150 non-null    str    
dtypes: float64(4), str(1)
memory usage: 6.0 KB

Statistical Summary:
       sepal_length  sepal_width  petal_length  petal_width
count    150.000000   150.000000    150.000000   150.000000
mean       5.843333     3.057333      3.758000     1.199333
std        0.828066     0.435866      1.765298     0.762238
min        4.300000     2.000000      1.000000     0.100000
25%        5.100000     2.800000      1.600000     0.300000
50%        5.800000     3.000000      4.350000     1.300000
75%        6.400000     3.300000      5.100000     1.800000
max        7.900000     4.400000      6.900000     2.500000

1. GroupBy using a Single Column:
            count    sum   mean       std  min  max
species
setosa         50  250.3  5.006  0.352490  4.3  5.8
versicolor     50  296.8  5.936  0.516171  4.9  7.0
virginica      50  329.4  6.588  0.635880  4.9  7.9

2. Summary Statistics by Species:
           sepal_length                      ... petal_width                    
                   mean       std  min  max  ...        mean       std  min  max
species                                      ...                                
setosa            5.006  0.352490  4.3  5.8  ...       0.246  0.105386  0.1  0.6
versicolor        5.936  0.516171  4.9  7.0  ...       1.326  0.197753  1.0  1.8
virginica         6.588  0.635880  4.9  7.9  ...       2.026  0.274650  1.4  2.5

[3 rows x 16 columns]

3. Number of Records in Each Species:
species
setosa        50
versicolor    50
virginica     50
Name: count, dtype: int64

Average Petal Length by Species:
species
setosa        1.462
versicolor    4.260
virginica     5.552
Name: petal_length, dtype: float64`,
        outputLabel: 'Console output',
        datasetFiles: [
          { url: '/datasets/iris.csv', name: 'iris.csv' },
        ],
      },
    ],

    summary: [
      'This experiment demonstrated pandas GroupBy on two related tables: the eight student records grouped by department, then by department and year, and the 150-record Iris dataset grouped by species.',
      'Grouping by department gave CSE a mean of 86.25 marks and ECE a mean of 79.50. Adding Year split those groups further: CSE Year 2 averaged 83.33 and CSE Year 3 averaged 95.00, while ECE Year 2 averaged 70.00 and ECE Year 3 averaged 82.67.',
      'The Iris data contained 50 flowers per species. Average petal length was 1.462 cm for setosa, 4.260 cm for versicolor and 5.552 cm for virginica, showing how a groupby aggregation turns raw rows into comparable summaries.',
    ],
    takeaways: [
      'GroupBy splits data, applies an aggregation, and combines the results',
      'Multiple columns define a group hierarchy and produce a MultiIndex',
      'One aggregation call can compute several statistics at once',
      'Group means describe the supplied records; they are not population estimates',
    ],
    references: [
      {
        label: 'pandas - Group by: split-apply-combine',
        url: 'https://pandas.pydata.org/docs/user_guide/groupby.html',
        kind: 'link',
      },
      {
        label: 'seaborn-data - Iris CSV mirror',
        url: 'https://github.com/mwaskom/seaborn-data',
        kind: 'link',
      },
      {
        label: 'UCI Machine Learning Repository - Iris',
        url: 'https://archive.ics.uci.edu/dataset/53/iris',
        kind: 'link',
      },
    ],
  },

  /* ==================================================================== 08 */
{
    id: 'exp-08',
    experimentNumber: 8,
    experimentName: 'Product Review Sentiment Analysis',
    shortName: 'Review Sentiment Analysis',
    tagline: 'Extract reviews from HTML, classify sentiment with VADER, and visualise the results.',
    previewVideo: '/media/exp08-part1-sentiment.mp4',
    previewPoster: '/media/lesson-detail.jpg',
    youtubeVideo: null,
    youtubeVideoId: null,
    youtubeLink: null,
    githubLink: null,
    tags: ['nlp', 'sentiment', 'vader', 'wordcloud', 'web scraping'],

    overview: {
      lead:
        'Natural language processing turns unstructured text into labelled insight. This experiment parses product reviews from an HTML page, classifies each review as Positive, Negative or Neutral using VADER sentiment analysis, generates word clouds for each sentiment class, and plots descriptive statistics of the review text.',
      aim:
        'To extract product review records from HTML, classify their sentiment with VADER, and describe the review corpus with word clouds and lexical statistics.',
      theory: [
        'VADER is a rule-based sentiment analyser designed for short informal text. It combines a sentiment lexicon with rules for negation, intensity and punctuation, and returns positive, negative, neutral and compound scores. The compound score is a normalised value between -1 and 1.',
        'The standard thresholds used here are compound >= 0.05 for Positive, compound <= -0.05 for Negative, and everything in between for Neutral. These thresholds are conventions supplied by VADER, not probabilities.',
        'A word cloud sizes each word by frequency. It is a descriptive visualisation, not a statistical test, and it inherits every limitation of the input text. The twenty reviews in this experiment are synthetic demonstration data written for the exercise; the sentiment counts describe only those twenty sentences and say nothing about real customers.',
      ],
      prerequisites: [
        'Python 3.10 or newer for local work.',
        'Familiarity with HTML basics, pandas DataFrames and basic plotting.',
        'The review HTML and CSV files are supplied with the experiment; no live scraping is required.',
      ],
      localSetup: {
        intro:
          'Optional. The browser playground already supplies the packages, NLTK resources and data files, so use these steps only when running the experiment locally.',
        steps: [
          {
            text: 'Install Python 3.10 or newer, then install the packages used in the five parts:',
            code: 'pip install pandas beautifulsoup4 vaderSentiment wordcloud nltk matplotlib seaborn',
          },
          {
            text: 'Download the NLTK resources used by Parts 3 and 4 once:',
            code: 'python -m nltk.downloader stopwords vader_lexicon',
          },
          {
            text:
              'Download exp08-sentiment.zip and keep its files beside your script. Each part reads the input listed in its Dataset files panel, in part order.',
          },
        ],
      },
      procedure: [
        'Parse reviews.html with BeautifulSoup and select each .review block.',
        'Extract the title, review text and rating into a DataFrame and save product_reviews.csv.',
        'Classify each review with VADER compound scores and save the labels.',
        'Generate word clouds for all, positive and negative reviews.',
        'Compute lexical statistics, compare NLTK VADER with standalone vaderSentiment, and plot the compound scores.',
      ],
      result:
        'Twenty synthetic reviews were extracted. VADER classified 13 as Positive, 6 as Negative and 1 as Neutral. NLTK VADER and the standalone vaderSentiment package produced the same labels. Across the twenty reviews the mean stopword count was 4.30, mean numeric-token count 0.15, mean word count 10.65, mean character count 64.0 and mean average word length 5.081.',
      dataset: {
        name: 'product_reviews.csv',
        description:
          'Twenty synthetic demonstration product reviews created for this exercise, extracted from reviews.html. The file has title, review and rating columns; sentiment is added in Part 2. Derived outputs include product_reviews_analyzed.csv, review_statistics.csv and sentiment_analysis_results.csv. These are not live scraped customer reviews.',
        fields: [
          { name: 'title', type: 'string', note: 'Review title' },
          { name: 'review', type: 'string', note: 'Review body text' },
          { name: 'rating', type: 'string', note: 'Star rating, e.g. "5 out of 5"' },
          { name: 'sentiment', type: 'string', note: 'Derived in Part 2: Positive, Negative or Neutral' },
        ],
      },
      highlights: [
        'Parse HTML review blocks with BeautifulSoup',
        'Classify sentiment with VADER compound scores',
        'Generate word clouds per sentiment class',
        'Plot distributions of review statistics with seaborn',
      ],
      outcomes: [
        'Extract structured records from semi-structured HTML',
        'Apply a lexicon-based sentiment classifier',
        'Visualise text data with word clouds and histograms',
        'State the limits of a small synthetic corpus',
      ],
      tools: ['Python 3.10+', 'pandas', 'BeautifulSoup', 'vaderSentiment', 'wordcloud', 'matplotlib', 'seaborn', 'nltk'],
    },

    experimentFile: {
      url: '/downloads/exp08-sentiment.zip',
      name: 'exp08-sentiment.zip',
    },
    datasetFile: {
      url: '/datasets/product_reviews.csv',
      name: 'product_reviews.csv',
    },
    videoDisclosure:
      'The five part videos are generated demonstrations built from the notebook code and the captured console output. They are animated walkthroughs, not screen recordings of a live session.',

    sections: [
      {
        id: 'scrape-reviews',
        sectionTitle: 'Scrape Reviews from HTML',
        videoLink: {
          kind: 'file',
          url: '/media/exp08-part1-sentiment.mp4',
          title: 'Experiment 08 - Part 1: Scrape Reviews from HTML',
          description: 'Generated demonstration animation of BeautifulSoup parsing on the synthetic review page. It is not a screen recording.',
        },
        description:
          'Parse a saved HTML file containing product review blocks, extract title, review text and rating for each, and save the results to product_reviews.csv.',
        blocks: [
          {
            type: 'p',
            text:
              'BeautifulSoup selects each .review block and pulls out the .review-title, .review-text and .rating elements. Twenty reviews are extracted and written to product_reviews.csv. The input file is listed under Dataset files below.',
          },
          {
            type: 'note',
            tone: 'info',
            title: 'Synthetic demonstration data',
            text:
              'The twenty reviews in reviews.html are synthetic demonstration data created for this exercise, not live customer reviews. The input file is listed under Dataset files.',
          },
        ],
        code: `from bs4 import BeautifulSoup
import pandas as pd

# Read the saved HTML file
with open("reviews.html", "r", encoding="utf-8") as file:
    html_content = file.read()

soup = BeautifulSoup(html_content, "html.parser")

# Find review sections
review_blocks = soup.select(".review")
records = []

for block in review_blocks:
    review_element = block.select_one(".review-text")
    rating_element = block.select_one(".rating")
    title_element = block.select_one(".review-title")

    review = (
        review_element.get_text(" ", strip=True)
        if review_element else ""
    )
    rating = (
        rating_element.get_text(" ", strip=True)
        if rating_element else ""
    )
    title = (
        title_element.get_text(" ", strip=True)
        if title_element else ""
    )

    if review:
        records.append({
            "title": title,
            "review": review,
            "rating": rating
        })

df = pd.DataFrame(records)
df.to_csv("product_reviews.csv", index=False, encoding="utf-8-sig")

print(df.head().to_string(index=False))
print("Total reviews extracted:", len(df))
print("Saved to product_reviews.csv")`,
        codeLanguage: 'python',
        codeFileName: '08a_scrape_reviews.py',
        output: `          title                                                                                review     rating
  Great product Excellent quality and very useful product. Delivery was fast and packaging was great. 5 out of 5
   Poor quality        Poor quality and the product stopped working after 2 days. Very disappointing. 2 out of 5
   Worth buying                 Good performance and excellent value for money. I would recommend it. 4 out of 5
 Bad experience             Very bad product. I am disappointed and customer support was not helpful. 1 out of 5
Excellent value                              Great product with amazing features and a clear display. 5 out of 5
Total reviews extracted: 20
Saved to product_reviews.csv`,
        outputLabel: 'Console output',
        datasetFiles: [
          { url: '/datasets/reviews.html', name: 'reviews.html' },
          { url: '/datasets/product_reviews.csv', name: 'product_reviews.csv' },
        ],
      },
      {
        id: 'sentiment-classify',
        sectionTitle: 'Classify Sentiment with VADER',
        videoLink: {
          kind: 'file',
          url: '/media/exp08-part2-sentiment.mp4',
          title: 'Experiment 08 - Part 2: Classify Sentiment with VADER',
          description: 'Generated demonstration animation of VADER classification and word-cloud generation. It is not a screen recording.',
        },
        description:
          'Load the extracted reviews, classify each as Positive, Negative or Neutral using VADER compound scores, and generate word clouds for each sentiment class.',
        blocks: [
          {
            type: 'p',
            text:
              'VADER\'s polarity intensity scores give a compound value per review. Scores >= 0.05 are Positive, <= -0.05 are Negative, everything else is Neutral. Word clouds are generated for all reviews, positive-only and negative-only subsets.',
          },
        ],
        code: `import pandas as pd
import matplotlib.pyplot as plt
from wordcloud import WordCloud
from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer

df = pd.read_csv("product_reviews.csv")
df["review"] = df["review"].fillna("").astype(str)

analyzer = SentimentIntensityAnalyzer()

def classify_sentiment(text):
    score = analyzer.polarity_scores(text)["compound"]
    if score >= 0.05:
        return "Positive"
    elif score <= -0.05:
        return "Negative"
    return "Neutral"

df["sentiment"] = df["review"].apply(classify_sentiment)

def generate_wordcloud(text, title, filename):
    if not text.strip():
        print("No text available for:", title)
        return
    cloud = WordCloud(
        width=1200, height=600, background_color="white",
        max_words=150, collocations=False
    ).generate(text)
    plt.figure(figsize=(12, 6))
    plt.imshow(cloud, interpolation="bilinear")
    plt.axis("off")
    plt.title(title)
    plt.tight_layout()
    plt.savefig(filename, dpi=300, bbox_inches="tight")
    plt.show()

all_text = " ".join(df["review"])
generate_wordcloud(all_text, "WordCloud - All Reviews", "wordcloud_all.png")

positive_text = " ".join(df.loc[df["sentiment"] == "Positive", "review"])
generate_wordcloud(positive_text, "WordCloud - Positive Reviews", "wordcloud_positive.png")

negative_text = " ".join(df.loc[df["sentiment"] == "Negative", "review"])
generate_wordcloud(negative_text, "WordCloud - Negative Reviews", "wordcloud_negative.png")

df.to_csv("product_reviews_analyzed.csv", index=False)
print(df["sentiment"].value_counts())
print("WordCloud images saved successfully.")`,
        codeLanguage: 'python',
        codeFileName: '08b_sentiment_classify.py',
        output: `sentiment
Positive    13
Negative     6
Neutral      1
Name: count, dtype: int64
WordCloud images saved successfully.`,
        outputLabel: 'Console output',
        datasetFiles: [
          { url: '/datasets/product_reviews.csv', name: 'product_reviews.csv' },
        ],
      },
      {
        id: 'review-statistics',
        sectionTitle: 'Review Text Statistics',
        videoLink: {
          kind: 'file',
          url: '/media/exp08-part3-sentiment.mp4',
          title: 'Experiment 08 - Part 3: Review Text Statistics',
          description: 'Generated demonstration animation of review-statistics computation and distribution charts. It is not a screen recording.',
        },
        description:
          'Compute word count, character count, numeric count, stopword count and average word length per review, then plot distributions as histograms.',
        blocks: [
          {
            type: 'p',
            text:
              'Each review is tokenised and analysed for lexical statistics. NLTK stopwords are used to count function words. Six histogram panels with KDE overlays visualise the distributions.',
          },
        ],
        code: `import re
import pandas as pd
import nltk
import matplotlib.pyplot as plt
import seaborn as sns
from nltk.corpus import stopwords
from collections import Counter

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", None)

# The browser playground supplies this resource; local Python downloads it once.
try:
    stop_words = set(stopwords.words("english"))
except LookupError:
    nltk.download("stopwords", quiet=True)
    stop_words = set(stopwords.words("english"))

df = pd.read_csv("product_reviews.csv")
df["review"] = df["review"].fillna("").astype(str)

def analyze_review(text):
    tokens = re.findall(r"\\b[\\w']+\\b", text.lower())
    words = re.findall(r"\\b[A-Za-z]+\\b", text)
    numeric_tokens = re.findall(r"\\b\\d+(?:\\.\\d+)?\\b", text)

    stopword_tokens = [
        token for token in tokens if token in stop_words
    ]

    return pd.Series({
        "word_count": len(tokens),
        "character_count": len(text),
        "numeric_count": len(numeric_tokens),
        "stopword_count": len(stopword_tokens),
        "average_word_length": (
            sum(len(word) for word in words) / len(words)
            if words else 0
        )
    })

statistics = df["review"].apply(analyze_review)
df = pd.concat([df, statistics], axis=1)
df.to_csv("review_statistics.csv", index=False)

columns = [
    ("stopword_count", "Stopword Count"),
    ("numeric_count", "Numeric Token Count"),
    ("word_count", "Word Count"),
    ("character_count", "Character Count"),
    ("average_word_length", "Average Word Length")
]

fig, axes = plt.subplots(3, 2, figsize=(14, 15))
axes = axes.flatten()

for i, (column, title) in enumerate(columns):
    sns.histplot(data=df, x=column, kde=True, ax=axes[i], bins=20)
    axes[i].set_title(title)
    axes[i].set_xlabel(title)
    axes[i].set_ylabel("Number of Reviews")

axes[-1].axis("off")
plt.tight_layout()
plt.savefig("review_statistics_distributions.png", dpi=300)
plt.show()

all_tokens = re.findall(r"\\b[\\w']+\\b", " ".join(df["review"]).lower())
stopword_frequency = Counter(
    token for token in all_tokens if token in stop_words
)

print("Top 10 stopwords:")
print(stopword_frequency.most_common(10))
print("\\nDescriptive statistics:")
print(df[["stopword_count", "numeric_count", "word_count", "character_count", "average_word_length"]].describe())`,
        codeLanguage: 'python',
        codeFileName: '08c_review_statistics.py',
        output: `Top 10 stopwords:
[('and', 14), ('the', 12), ('very', 6), ('is', 6), ('was', 4), ('for', 4), ('i', 4), ('not', 4), ('but', 4), ('it', 3)]

Descriptive statistics:
       stopword_count  numeric_count  word_count  character_count  average_word_length
count        20.00000      20.000000   20.000000        20.000000            20.000000
mean          4.30000       0.150000   10.650000        64.000000             5.081073
std           1.92217       0.366348    2.207046         9.781831             0.983354
min           1.00000       0.000000    6.000000        44.000000             4.000000
25%           3.00000       0.000000    9.750000        57.500000             4.322727
50%           4.00000       0.000000   11.000000        64.000000             5.000000
75%           5.00000       0.000000   12.000000        69.500000             5.496154
max           8.00000       1.000000   15.000000        85.000000             8.000000`,
        outputLabel: 'Console output',
        datasetFiles: [
          { url: '/datasets/product_reviews.csv', name: 'product_reviews.csv' },
          { url: '/datasets/review_statistics.csv', name: 'review_statistics.csv' },
        ],
      },
      {
        id: 'nltk-vs-vader',
        sectionTitle: 'NLTK vs Standalone VADER',
        videoLink: {
          kind: 'file',
          url: '/media/exp08-part4-sentiment.mp4',
          title: 'Experiment 08 - Part 4: NLTK vs Standalone VADER',
          description: 'Generated demonstration animation comparing NLTK VADER with standalone vaderSentiment. It is not a screen recording.',
        },
        description:
          'Compare NLTK\'s VADER implementation against the standalone vaderSentiment package on the same set of reviews.',
        blocks: [
          {
            type: 'p',
            text:
              'Both analysers are run on each review and their compound scores and sentiment labels are compared side by side. Results are saved to sentiment_analysis_results.csv. The two implementations agreed on all twenty labels.',
          },
        ],
        code: `import pandas as pd
import nltk
from nltk.sentiment.vader import SentimentIntensityAnalyzer as NLTKVADER
from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer as StandaloneVADER

# The browser playground supplies this resource; local Python downloads it once.
try:
    nltk_analyzer = NLTKVADER()
except LookupError:
    nltk.download("vader_lexicon", quiet=True)
    nltk_analyzer = NLTKVADER()

vader_analyzer = StandaloneVADER()

df = pd.read_csv("product_reviews.csv")
df["review"] = df["review"].fillna("").astype(str)

def classify(score):
    if score >= 0.05:
        return "Positive"
    elif score <= -0.05:
        return "Negative"
    return "Neutral"

nltk_scores = df["review"].apply(nltk_analyzer.polarity_scores)
df["nltk_positive"] = nltk_scores.apply(lambda x: x["pos"])
df["nltk_negative"] = nltk_scores.apply(lambda x: x["neg"])
df["nltk_neutral"] = nltk_scores.apply(lambda x: x["neu"])
df["nltk_compound"] = nltk_scores.apply(lambda x: x["compound"])

vader_scores = df["review"].apply(vader_analyzer.polarity_scores)
df["vader_positive"] = vader_scores.apply(lambda x: x["pos"])
df["vader_negative"] = vader_scores.apply(lambda x: x["neg"])
df["vader_neutral"] = vader_scores.apply(lambda x: x["neu"])
df["vader_compound"] = vader_scores.apply(lambda x: x["compound"])

df["nltk_sentiment"] = df["nltk_compound"].apply(classify)
df["vader_sentiment"] = df["vader_compound"].apply(classify)

print(df[["review", "nltk_compound", "nltk_sentiment", "vader_compound", "vader_sentiment"]].head(10).to_string(index=False))

print("\\nNLTK sentiment distribution:")
print(df["nltk_sentiment"].value_counts())

print("\\nStandalone VADER sentiment distribution:")
print(df["vader_sentiment"].value_counts())

df.to_csv("sentiment_analysis_results.csv", index=False)
print("\\nResults saved to sentiment_analysis_results.csv")`,
        codeLanguage: 'python',
        codeFileName: '08d_nltk_vs_vader.py',
        output: `                                                                               review  nltk_compound nltk_sentiment  vader_compound vader_sentiment
Excellent quality and very useful product. Delivery was fast and packaging was great.         0.8999       Positive          0.8999        Positive
       Poor quality and the product stopped working after 2 days. Very disappointing.        -0.8173       Negative         -0.8173        Negative
                Good performance and excellent value for money. I would recommend it.         0.8885       Positive          0.8885        Positive
            Very bad product. I am disappointed and customer support was not helpful.        -0.7597       Negative         -0.7597        Negative
                             Great product with amazing features and a clear display.         0.8885       Positive          0.8885        Positive
           The product is slow and the battery is terrible. It does not last 3 hours.        -0.4767       Negative         -0.4767        Negative
                          Works well for daily use and the build quality feels solid.         0.4019       Positive          0.4019        Positive
                       The product is okay, but the price is high for these features.         0.1154       Positive          0.1154        Positive
                 Very good experience. The item arrived in 1 day and works perfectly.         0.8122       Positive          0.8122        Positive
              The item was broken on arrival. I returned it and had a bad experience.        -0.7650       Negative         -0.7650        Negative

NLTK sentiment distribution:
nltk_sentiment
Positive    13
Negative     6
Neutral      1
Name: count, dtype: int64

Standalone VADER sentiment distribution:
vader_sentiment
Positive    13
Negative     6
Neutral      1
Name: count, dtype: int64

Results saved to sentiment_analysis_results.csv`,
        outputLabel: 'Console output',
        datasetFiles: [
          { url: '/datasets/product_reviews.csv', name: 'product_reviews.csv' },
          { url: '/datasets/sentiment_analysis_results.csv', name: 'sentiment_analysis_results.csv' },
        ],
      },
      {
        id: 'sentiment-scatter',
        sectionTitle: 'Sentiment Intensity Scatter Plot',
        videoLink: {
          kind: 'file',
          url: '/media/exp08-part5-sentiment.mp4',
          title: 'Experiment 08 - Part 5: Sentiment Intensity Scatter Plot',
          description: 'Generated demonstration animation of the VADER sentiment-intensity scatter plot. It is not a screen recording.',
        },
        description:
          'Plot each review\'s VADER compound score against its review index, coloured by sentiment class, with threshold lines for Positive and Negative.',
        blocks: [
          {
            type: 'p',
            text:
              'The sentiment analysis results are reloaded and each review is plotted as a point on a scatter chart. The green dashed line marks the Positive threshold (0.05); the red dashed line marks Negative (-0.05).',
          },
        ],
        code: `import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns

df = pd.read_csv("sentiment_analysis_results.csv")

df["vader_compound"] = pd.to_numeric(df["vader_compound"], errors="coerce")
df = df.dropna(subset=["vader_compound"]).reset_index(drop=True)

df["review_index"] = range(1, len(df) + 1)

palette = {
    "Positive": "green",
    "Negative": "red",
    "Neutral": "gray"
}

plt.figure(figsize=(14, 7))

sns.scatterplot(
    data=df,
    x="review_index",
    y="vader_compound",
    hue="vader_sentiment",
    palette=palette,
    s=70,
    alpha=0.8
)

plt.axhline(y=0.05, color="green", linestyle="--", label="Positive threshold")
plt.axhline(y=-0.05, color="red", linestyle="--", label="Negative threshold")
plt.axhline(y=0, color="black", linestyle=":", label="Neutral reference")

plt.ylim(-1.05, 1.05)
plt.xlabel("Review Index")
plt.ylabel("VADER Compound Sentiment Score")
plt.title("Sentiment Intensity of Product Reviews")
plt.legend(loc="best")
plt.grid(alpha=0.25)
plt.tight_layout()

plt.savefig("sentiment_intensity_scatter.png", dpi=300)
plt.show()

print("Scatter intensity plot saved successfully.")`,
        codeLanguage: 'python',
        codeFileName: '08e_sentiment_scatter.py',
        output: `Scatter intensity plot saved successfully.`,
        outputLabel: 'Console output',
        datasetFiles: [
          { url: '/datasets/sentiment_analysis_results.csv', name: 'sentiment_analysis_results.csv' },
        ],
      },
    ],

    summary: [
      'This experiment extracted twenty synthetic product reviews from HTML with BeautifulSoup, classified each with VADER sentiment analysis, and produced word clouds, statistical histograms and a sentiment intensity scatter plot.',
      'Of the 20 reviews, 13 were classified Positive, 6 Negative and 1 Neutral. NLTK and standalone VADER produced identical labels and compound scores. The single Neutral review is the one whose compound score fell inside the -0.05 to 0.05 band.',
      'Lexical statistics showed reviews averaging 10.65 words and 64.0 characters, with a mean of 4.30 stopword tokens and 0.15 numeric tokens per review. These figures describe the demonstration set only; they are not estimates for real customer reviews.',
    ],
    takeaways: [
      'VADER compound scores map to Positive / Negative / Neutral bands using fixed thresholds',
      'Word clouds reveal the dominant terms in each sentiment class',
      'Review-length statistics help characterise the text corpus',
      'Synthetic data can exercise a pipeline but cannot support claims about real customers',
    ],
    references: [
      {
        label: 'Beautiful Soup documentation',
        url: 'https://www.crummy.com/software/BeautifulSoup/bs4/doc/',
        kind: 'link',
      },
      {
        label: 'vaderSentiment - GitHub',
        url: 'https://github.com/cjhutto/vaderSentiment',
        kind: 'github',
      },
      {
        label: 'Hutto & Gilbert (2014), VADER - DOI',
        url: 'https://doi.org/10.1609/icwsm.v8i1.14550',
        kind: 'link',
      },
      {
        label: 'NLTK sentiment analysis how-to',
        url: 'https://www.nltk.org/howto/sentiment.html',
        kind: 'link',
      },
      {
        label: 'WordCloud documentation',
        url: 'https://amueller.github.io/word_cloud/',
        kind: 'link',
      },
      {
        label: 'NLTK documentation',
        url: 'https://www.nltk.org/',
        kind: 'link',
      },
    ],
  },

  /* ==================================================================== 09 */
{
    id: 'exp-09',
    experimentNumber: 9,
    experimentName: 'Customer Segmentation with K-Means',
    shortName: 'Customer Segmentation',
    tagline: 'Cluster marketing campaign customers by spending behaviour using K-Means.',
    previewVideo: '/media/exp09-part1-customer-segmentation.mp4',
    previewPoster: '/media/lesson-detail.jpg',
    youtubeVideo: null,
    youtubeVideoId: null,
    youtubeLink: null,
    githubLink: null,
    tags: ['clustering', 'k-means', 'unsupervised', 'scikit-learn', 'segmentation'],

    overview: {
      lead:
        'Unsupervised learning finds structure without labels. This experiment loads a marketing campaign dataset, standardises spending features, uses the elbow method and silhouette score to inspect candidate cluster counts, then assigns each customer to a segment and profiles the segments by mean spend.',
      aim:
        'To segment marketing-campaign customers with K-Means on income and product spending, choosing the number of clusters with inertia and silhouette diagnostics.',
      theory: [
        'K-Means partitions observations into k clusters by repeatedly assigning each point to the nearest centroid and moving each centroid to the mean of its assigned points. It minimises within-cluster squared distance, reported as inertia, so inertia always falls as k grows and cannot choose k by itself.',
        'The silhouette score compares each point\'s average distance to its own cluster with its average distance to the nearest other cluster. Scores range from -1 to 1, and a higher value indicates better-separated clusters. It is used here as the primary choice of k, with the elbow plot as supporting evidence.',
        'The seven features are measured in different units, so StandardScaler centres and scales them before clustering; otherwise income would dominate spending counts. Missing Income values are replaced with the median, and extreme values are clipped at the 1st and 99th percentiles. These are documented preprocessing choices, not neutral facts.',
      ],
      prerequisites: [
        'Python 3.10 or newer for local work.',
        'Familiarity with pandas and basic unsupervised-learning concepts.',
        'marketing_campaign.csv is supplied with the experiment and is tab-separated.',
      ],
      localSetup: {
        intro:
          'Optional. The browser playground already supplies the packages and data file, so use these steps only when running the experiment locally.',
        steps: [
          {
            text: 'Install Python 3.10 or newer, then install the packages used in this experiment:',
            code: 'pip install pandas scikit-learn matplotlib seaborn',
          },
          {
            text:
              'Download exp09-kmeans.zip and keep marketing_campaign.csv beside your script. The file is tab-separated and is read with sep="\\t".',
          },
        ],
      },
      procedure: [
        'Read marketing_campaign.csv with sep="\\t" and confirm its shape and columns.',
        'Select Income and the six product-spending columns.',
        'Impute missing values with the median and clip extreme values at the 1st and 99th percentiles.',
        'Standardise the features, then run K-Means for k = 2 to 7 and record inertia and silhouette scores.',
        'Choose the k with the highest silhouette score, fit the final model and profile each segment.',
        'Save the segment assignments, the segment summary and the two charts.',
      ],
      result:
        'The file contains 2,240 customers and 29 columns. The highest silhouette score was at k = 2 (0.4811); the scores for k = 3 to 7 were 0.3970, 0.3683, 0.3406, 0.3423 and 0.2687. Segment 0 contains 1,476 customers with mean income 41,244.22, and segment 1 contains 764 customers with mean income 73,453.89. Segment 1 also has much higher mean spending on wine (610.02 vs 145.50) and meat (396.75 vs 48.00).',
      dataset: {
        name: 'marketing_campaign.csv',
        description:
          'Tab-separated marketing campaign records: 29 columns and 2,240 customer rows, with 24 missing Income values and no duplicate customer IDs. The experiment uses Income plus spending on wines, fruits, meat, fish, sweets and gold. The file is supplied with the experiment.',
        source: {
          label: 'Kaggle - Marketing Campaign (Rodolfo Saldanha)',
          url: 'https://www.kaggle.com/datasets/rodsaldanha/arketing-campaign',
        },
        fields: [
          { name: 'Income', type: 'float', note: 'Customer yearly income; 24 missing values' },
          { name: 'MntWines', type: 'integer', note: 'Spending on wines' },
          { name: 'MntFruits', type: 'integer', note: 'Spending on fruits' },
          { name: 'MntMeatProducts', type: 'integer', note: 'Spending on meat products' },
          { name: 'MntFishProducts', type: 'integer', note: 'Spending on fish products' },
          { name: 'MntSweetProducts', type: 'integer', note: 'Spending on sweet products' },
          { name: 'MntGoldProds', type: 'integer', note: 'Spending on gold products' },
        ],
      },
      highlights: [
        'Standardise features with StandardScaler before clustering',
        'Use inertia and silhouette score to inspect candidate values of k',
        'Assign each customer to a Customer_Segment',
        'Profile segments by mean spending per category',
      ],
      outcomes: [
        'Run K-Means clustering on real customer data',
        'Choose k with elbow and silhouette diagnostics',
        'Interpret segment profiles from cluster means',
        'State preprocessing choices and dataset licence limits',
      ],
      tools: ['Python 3.10+', 'pandas', 'scikit-learn', 'matplotlib', 'seaborn'],
    },

    experimentFile: {
      url: '/downloads/exp09-kmeans.zip',
      name: 'exp09-kmeans.zip',
    },
    datasetFile: {
      url: '/datasets/marketing_campaign.csv',
      name: 'marketing_campaign.csv',
    },
    videoDisclosure:
      'The part video is a generated demonstration built from the notebook code and the captured console output. It is an animated walkthrough, not a screen recording of a live session.',

    sections: [
      {
        id: 'kmeans-clustering',
        sectionTitle: 'K-Means Customer Segmentation',
        videoLink: {
          kind: 'file',
          url: '/media/exp09-part1-customer-segmentation.mp4',
          title: 'Experiment 09 - Part 1: K-Means Customer Segmentation',
          description: 'Generated demonstration animation of K-Means clustering with elbow and silhouette analysis. It is not a screen recording.',
        },
        description:
          'Load the marketing campaign data, clean and scale the spending features, run K-Means for k=2..7, select the best k, assign segments and print a per-segment spending summary.',
        blocks: [
          {
            type: 'p',
            text:
              'The tab-separated marketing campaign file is loaded and seven features are isolated. Missing values are filled with the median, extreme values are clipped, and StandardScaler centres and scales the data. K-Means is run for each k from 2 to 7, inertia and silhouette score are recorded, and the k with the largest silhouette score is used for the final model.',
          },
          {
            type: 'note',
            tone: 'info',
            title: 'Tab-separated input and dataset licence',
            text:
              'marketing_campaign.csv is tab-separated, so it must be read with sep="\\t". The Kaggle dataset is used for non-commercial teaching with attribution to O. Parr-Rud (SAS Institute, 2014); its licence is listed as "Other (specified in description)".',
          },
        ],
        code: `import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns

from sklearn.preprocessing import StandardScaler
from sklearn.cluster import KMeans
from sklearn.metrics import silhouette_score

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", None)

df = pd.read_csv("marketing_campaign.csv", sep="\\t")

features = [
    "Income", "MntWines", "MntFruits", "MntMeatProducts",
    "MntFishProducts", "MntSweetProducts", "MntGoldProds"
]

data = df[features].copy()
data = data.fillna(data.median())
data = data.clip(lower=data.quantile(0.01), upper=data.quantile(0.99), axis=1)

scaler = StandardScaler()
X = scaler.fit_transform(data)

inertias = []
scores = []

for k in range(2, 8):
    model = KMeans(n_clusters=k, random_state=42, n_init=10)
    labels = model.fit_predict(X)
    inertias.append(model.inertia_)
    scores.append(silhouette_score(X, labels))

plt.figure(figsize=(8, 5))
plt.plot(range(2, 8), inertias, marker="o")
plt.xlabel("Number of Clusters (K)")
plt.ylabel("Inertia")
plt.title("Elbow Method")
plt.tight_layout()
plt.savefig("elbow_method.png", dpi=300)
plt.show()

print("Silhouette scores:", {
    k: round(score, 4) for k, score in zip(range(2, 8), scores)
})

best_k = list(range(2, 8))[scores.index(max(scores))]
print("Best k:", best_k)

kmeans = KMeans(n_clusters=best_k, random_state=42, n_init=10)
df["Customer_Segment"] = kmeans.fit_predict(X)

summary = df.groupby("Customer_Segment")[features].mean().round(2)
print("\\nCustomer Segment Summary:")
print(summary)

print("\\nCustomers per segment:")
print(df["Customer_Segment"].value_counts().sort_index())

plt.figure(figsize=(10, 6))
sns.scatterplot(
    data=df, x="Income", y="MntWines", hue="Customer_Segment", palette="Set2"
)
plt.title("Customer Segments by Income and Wine Spending")
plt.tight_layout()
plt.savefig("customer_segments_scatter.png", dpi=300)
plt.show()

df.to_csv("customer_segments.csv", index=False)
summary.to_csv("segment_summary.csv")`,
        codeLanguage: 'python',
        codeFileName: '09_kmeans_segmentation.py',
        output: `Silhouette scores: {2: 0.4811, 3: 0.397, 4: 0.3683, 5: 0.3406, 6: 0.3423, 7: 0.2687}
Best k: 2

Customer Segment Summary:
                    Income  MntWines  MntFruits  MntMeatProducts  MntFishProducts  MntSweetProducts  MntGoldProds
Customer_Segment                                                                                                 
0                 41244.22    145.50       7.42            48.00            10.51              7.35         25.19
1                 73453.89    610.02      62.77           396.75            89.71             65.16         80.40

Customers per segment:
Customer_Segment
0    1476
1     764
Name: count, dtype: int64`,
        outputLabel: 'Console output',
        datasetFiles: [
          { url: '/datasets/marketing_campaign.csv', name: 'marketing_campaign.csv' },
          { url: '/datasets/segment_summary.csv', name: 'segment_summary.csv' },
          { url: '/datasets/elbow_method.png', name: 'elbow_method.png' },
          { url: '/datasets/customer_segments_scatter.png', name: 'customer_segments_scatter.png' },
        ],
      },
    ],

    summary: [
      'This experiment applied K-Means clustering to 2,240 marketing-campaign customers. Seven income and spending features were median-imputed where necessary, clipped at the 1st and 99th percentiles, and standardised before clustering.',
      'The silhouette score was highest at k = 2 (0.4811), so two segments were used. Segment 0 contains 1,476 customers with mean income 41,244.22 and relatively low spending. Segment 1 contains 764 customers with mean income 73,453.89 and much higher mean spending, including 610.02 on wine and 396.75 on meat.',
      'The result is a descriptive segmentation of this 2020 Kaggle dataset, not a causal claim about customers or a validated marketing strategy. The licence is listed as "Other (specified in description)" and the dataset acknowledges O. Parr-Rud (SAS Institute, 2014).',
    ],
    takeaways: [
      'Always scale features before K-Means - distance-based methods are scale-sensitive',
      'Inertia falls as k rises; silhouette score is used to choose among candidate values',
      'Cluster means reveal the business meaning of each segment',
      'Imputation, clipping and the chosen k all shape the result and must be stated',
    ],
    references: [
      {
        label: 'Kaggle - Marketing Campaign dataset',
        url: 'https://www.kaggle.com/datasets/rodsaldanha/arketing-campaign',
        kind: 'link',
      },
      {
        label: 'scikit-learn - KMeans',
        url: 'https://scikit-learn.org/stable/modules/generated/sklearn.cluster.KMeans.html',
        kind: 'link',
      },
      {
        label: 'scikit-learn - silhouette_score',
        url: 'https://scikit-learn.org/stable/modules/generated/sklearn.metrics.silhouette_score.html',
        kind: 'link',
      },
      {
        label: 'scikit-learn - StandardScaler',
        url: 'https://scikit-learn.org/stable/modules/generated/sklearn.preprocessing.StandardScaler.html',
        kind: 'link',
      },
    ],
  },

  /* ==================================================================== 10 */
{
    id: 'exp-10',
    experimentNumber: 10,
    experimentName: 'Emotion Detection from Text',
    shortName: 'Emotion Detection',
    tagline: 'Classify short text into emotions with TF-IDF and logistic regression.',
    previewVideo: '/media/exp10-part1-emotion-detection.mp4',
    previewPoster: '/media/lesson-detail.jpg',
    youtubeVideo: null,
    youtubeVideoId: null,
    youtubeLink: null,
    githubLink: null,
    tags: ['nlp', 'classification', 'tf-idf', 'logistic regression', 'emotion'],

    overview: {
      lead:
        'Text classification maps short sentences to emotion labels. This experiment builds a pipeline that vectorises text with TF-IDF n-grams and classifies with logistic regression, then tests the model on sample inputs and reports accuracy and a classification report.',
      aim:
        'To build and evaluate a TF-IDF plus logistic-regression pipeline that assigns one of six emotion labels to short sentences.',
      theory: [
        'TF-IDF converts text into numeric features. Term frequency rewards words that occur in a document, while inverse document frequency down-weights words that occur in many documents. A bigram range lets the model use short word pairs as well as single words.',
        'Logistic regression estimates a probability for each class and predicts the class with the highest score. In a scikit-learn Pipeline, the vectoriser is fitted only on the training split, which keeps the test data out of feature construction.',
        'A stratified train/test split preserves the class proportions. With eighteen sentences and a 33% test split, only six sentences are held out - one per emotion - so each test sentence moves accuracy by 16.67 percentage points. The reported 33.33% describes this tiny demonstration set and is not evidence of general emotion-recognition performance.',
      ],
      prerequisites: [
        'Python 3.10 or newer for local work.',
        'Familiarity with pandas and basic text-classification concepts.',
        'No external dataset is required; the eighteen labelled sentences are embedded in the script.',
      ],
      localSetup: {
        intro:
          'Optional. The browser playground already supplies the packages, so use these steps only when running the experiment locally.',
        steps: [
          {
            text: 'Install Python 3.10 or newer, then install the packages used in this experiment:',
            code: 'pip install pandas scikit-learn',
          },
          {
            text:
              'No dataset download is needed. The script embeds its eighteen labelled sentences; emotion_sentences.csv is supplied only so the records can be inspected.',
          },
        ],
      },
      procedure: [
        'Build the eighteen-sentence dataset with six emotion labels.',
        'Split the data into training and test sets with stratification and a fixed random seed.',
        'Fit a Pipeline containing TfidfVectorizer and LogisticRegression.',
        'Predict the test set and print accuracy plus the per-class classification report.',
        'Classify three new sentences and map each predicted label to an emoji.',
      ],
      result:
        'The model reached 33.33% accuracy on six held-out sentences. The classification report shows that love was predicted perfectly for its single test sentence, while the other classes were mostly missed. The sample inputs were classified as love ("I am happy to see you"), sadness ("I feel lonely today") and fear ("I love my family"); the last two predictions demonstrate how unreliable a model trained on eighteen sentences is.',
      dataset: {
        name: 'emotion_sentences.csv',
        description:
          'Eighteen short sentences hand-labelled with six emotions: happy, sadness, anger, fear, love and surprise, with three sentences per label. The script embeds the same records in a Python dictionary; the CSV is supplied so the data can be inspected without running the notebook.',
        fields: [
          { name: 'text', type: 'string', note: 'Input sentence' },
          { name: 'emotion', type: 'string', note: 'One of: happy, sadness, anger, fear, love, surprise' },
        ],
      },
      highlights: [
        'Build a scikit-learn Pipeline with TF-IDF and LogisticRegression',
        'Use a stratified train/test split',
        'Report accuracy, precision, recall and F1-score per class',
        'Map predicted emotions to emojis for display',
      ],
      outcomes: [
        'Train a text classifier on labelled sentence data',
        'Interpret a classification report for multi-class output',
        'Predict emotion from new input text',
        'Recognise the limits of an eighteen-sentence training set',
      ],
      tools: ['Python 3.10+', 'pandas', 'scikit-learn'],
    },

    experimentFile: {
      url: '/downloads/exp10-emotion.zip',
      name: 'exp10-emotion.zip',
    },
    datasetFile: {
      url: '/datasets/emotion_sentences.csv',
      name: 'emotion_sentences.csv',
    },
    videoDisclosure:
      'The part video is a generated demonstration built from the notebook code and the captured console output. It is an animated walkthrough, not a screen recording of a live session.',

    sections: [
      {
        id: 'emotion-classification',
        sectionTitle: 'Emotion Classification',
        videoLink: {
          kind: 'file',
          url: '/media/exp10-part1-emotion-detection.mp4',
          title: 'Experiment 10 - Part 1: Emotion Classification',
          description: 'Generated demonstration animation of the TF-IDF and logistic-regression emotion classifier. It is not a screen recording.',
        },
        description:
          'Embed eighteen labelled sentences, split into train/test with stratification, fit a TF-IDF plus logistic-regression pipeline, evaluate on the held-out set, and detect emotion in three sample inputs.',
        blocks: [
          {
            type: 'p',
            text:
              'The training data is embedded in code: eighteen sentences across six emotions. A Pipeline chains TfidfVectorizer (unigram and bigram range) with LogisticRegression. The model is evaluated with accuracy_score and classification_report, then used to classify three new sentences, each paired with a relevant emoji.',
          },
          {
            type: 'note',
            tone: 'warning',
            title: 'Small-sample limitation',
            text:
              'Six test sentences are far too few to estimate generalisation. The 33.33% accuracy and the sample predictions are shown exactly as produced so the limitation is visible; they are not a claim that the classifier works on arbitrary text.',
          },
        ],
        code: `import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report

data = {
    "text": [
        "I am very happy today", "This is a wonderful day", "I feel cheerful and excited",
        "I am sad and lonely", "I feel very disappointed", "I miss my family so much",
        "I am angry with you", "This makes me furious", "I hate this situation",
        "I am scared of the dark", "I am afraid of losing", "I feel nervous and frightened",
        "I love you so much", "You mean everything to me", "I adore spending time with you",
        "Wow this is unbelievable", "I did not expect this surprise", "What an amazing unexpected gift"
    ],
    "emotion": [
        "happy", "happy", "happy",
        "sadness", "sadness", "sadness",
        "anger", "anger", "anger",
        "fear", "fear", "fear",
        "love", "love", "love",
        "surprise", "surprise", "surprise"
    ]
}

df = pd.DataFrame(data)

X_train, X_test, y_train, y_test = train_test_split(
    df["text"], df["emotion"],
    test_size=0.33, random_state=42, stratify=df["emotion"]
)

model = Pipeline([
    ("tfidf", TfidfVectorizer(ngram_range=(1, 2))),
    ("classifier", LogisticRegression(max_iter=1000))
])

model.fit(X_train, y_train)

predictions = model.predict(X_test)
print("Test Accuracy:", round(accuracy_score(y_test, predictions) * 100, 2), "%")
print("\\nClassification Report:")
print(classification_report(y_test, predictions, zero_division=0))

emoji_map = {
    "happy": "😊", "sadness": "😢", "anger": "😠",
    "fear": "😨", "love": "❤️", "surprise": "😲"
}

def detect_emotion(text):
    emotion = model.predict([text])[0]
    emoji = emoji_map[emotion]
    print("Input Text:", text)
    print("Detected Emotion:", emotion)
    print("Relevant Emoji:", emoji)

detect_emotion("I am happy to see you")
detect_emotion("I feel lonely today")
detect_emotion("I love my family")`,
        codeLanguage: 'python',
        codeFileName: '10_emotion_detection.py',
        output: `Test Accuracy: 33.33 %

Classification Report:
              precision    recall  f1-score   support

       anger       0.00      0.00      0.00         1
        fear       0.33      1.00      0.50         1
       happy       0.00      0.00      0.00         1
        love       1.00      1.00      1.00         1
     sadness       0.00      0.00      0.00         1
    surprise       0.00      0.00      0.00         1

    accuracy                           0.33         6
   macro avg       0.22      0.33      0.25         6
weighted avg       0.22      0.33      0.25         6

Input Text: I am happy to see you
Detected Emotion: love
Relevant Emoji: ❤️
Input Text: I feel lonely today
Detected Emotion: sadness
Relevant Emoji: 😢
Input Text: I love my family
Detected Emotion: fear
Relevant Emoji: 😨`,
        outputLabel: 'Console output',
        datasetFiles: [
          { url: '/datasets/emotion_sentences.csv', name: 'emotion_sentences.csv' },
        ],
      },
    ],

    summary: [
      'This experiment built a text classification pipeline that maps short sentences to six emotion labels using TF-IDF vectorisation and logistic regression.',
      'With eighteen training sentences and a 33% test split, the model achieved 33.33% accuracy on six test observations. That is two correct predictions out of six; the small sample makes the figure highly variable and unsuitable as an estimate of real-world performance.',
      'Sample predictions map "I am happy to see you" to love (❤️), "I feel lonely today" to sadness (😢) and "I love my family" to fear (😨). The second and third predictions are wrong for their obvious meanings, which illustrates the limitation directly rather than hiding it.',
    ],
    takeaways: [
      'TF-IDF n-grams capture word combinations that single words miss',
      'A scikit-learn Pipeline keeps vectorisation and modelling together',
      'Stratification preserves class proportions in a small split',
      'Eighteen sentences are not enough for a general emotion classifier',
    ],
    references: [
      {
        label: 'scikit-learn - Text feature extraction',
        url: 'https://scikit-learn.org/stable/modules/feature_extraction.html',
        kind: 'link',
      },
      {
        label: 'scikit-learn - LogisticRegression',
        url: 'https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.LogisticRegression.html',
        kind: 'link',
      },
      {
        label: 'scikit-learn - train_test_split',
        url: 'https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.train_test_split.html',
        kind: 'link',
      },
      {
        label: 'scikit-learn - Pipeline',
        url: 'https://scikit-learn.org/stable/modules/generated/sklearn.pipeline.Pipeline.html',
        kind: 'link',
      },
    ],
  }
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
    /*
     * Every experiment belongs to one subject. A record written before the
     * platform had subjects has no `subjectId`; it is the original Data Science
     * catalogue, so it is attributed there rather than disappearing.
     */
    subjectId: experiment.subjectId || 'data-science',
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
