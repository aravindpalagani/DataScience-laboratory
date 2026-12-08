/**
 * Section content that already shipped with the project.
 *
 * Tools, Resources and Lab used to be three static Data Science pages. Every
 * subject now owns those sections as ordinary entries in the same content
 * block, so the original copy lives here as seed data instead of in a
 * component. It is normalised through the same `normaliseSubjectEntry` path as
 * anything a developer creates, which means it can be edited, unpublished and
 * deleted exactly like any other record.
 *
 * The defaults are keyed by subject id rather than checked for in a component:
 * adding defaults for another subject is a data change, not a code change.
 */

export const SUBJECT_SECTION_DEFAULTS = {
  'data-science': {
    tools: [
      {
        id: 'ds-tool-python-playground',
        title: 'Python Playground',
        description:
          'Run Python code in the browser within any experiment part. The playground loads packages on demand and displays output inline.',
        url: '/',
        icon: 'code',
        type: 'Interactive',
        published: true,
      },
      {
        id: 'ds-tool-pandas',
        title: 'pandas',
        description:
          'Data manipulation and analysis library used in Experiments 1, 7 and 8 for GroupBy, reshaping and summary statistics.',
        url: 'https://pandas.pydata.org/docs/',
        icon: 'fileText',
        type: 'Library',
        published: true,
      },
      {
        id: 'ds-tool-scikit-learn',
        title: 'scikit-learn',
        description:
          'Machine learning library used in Experiments 2, 9 and 10 for regression, clustering and classification.',
        url: 'https://scikit-learn.org/stable/',
        icon: 'chart',
        type: 'Library',
        published: true,
      },
      {
        id: 'ds-tool-matplotlib',
        title: 'Matplotlib',
        description:
          'Plotting library used in Experiment 3 for dashboards and in Experiments 8 and 9 for statistical visualisations.',
        url: 'https://matplotlib.org/stable/',
        icon: 'chart',
        type: 'Library',
        published: true,
      },
      {
        id: 'ds-tool-jupyter',
        title: 'Jupyter Notebook',
        description:
          'Interactive notebook environment referenced in experiment setup steps. Download notebooks from any experiment page.',
        url: 'https://jupyter.org/install',
        icon: 'book',
        type: 'Environment',
        published: true,
      },
      {
        id: 'ds-tool-vader',
        title: 'vaderSentiment',
        description:
          'Lexicon-based sentiment analyser used in Experiment 8 to classify product reviews as Positive, Negative or Neutral.',
        url: 'https://github.com/cjhutto/vaderSentiment',
        icon: 'sparkles',
        type: 'Library',
        published: true,
      },
    ],
    resources: [
      {
        id: 'ds-resource-datasets',
        title: 'Datasets',
        description:
          'Datasets used in the experiments. Open the experiment that introduces each file to inspect or download it.',
        icon: 'database',
        items: [
          { label: 'monthly_sales_expenses.csv', url: '/experiments/exp-01/overview' },
          { label: 'advertising.csv', url: '/experiments/exp-02/overview' },
          { label: 'student_marks.csv', url: '/experiments/exp-07/overview' },
          { label: 'marketing_campaign.csv', url: '/experiments/exp-09/overview' },
          { label: 'product_reviews.csv', url: '/experiments/exp-08/overview' },
        ],
        published: true,
      },
      {
        id: 'ds-resource-notebooks',
        title: 'Notebooks & Source',
        description:
          "Downloadable notebooks and Python source files from each experiment's Implementation section.",
        icon: 'book',
        items: [
          { label: '01_eda.py', url: '/experiments/exp-01/sections/implementation' },
          { label: '02_linear_regression.py', url: '/experiments/exp-02/sections/implementation' },
          { label: '03_visualisation.py', url: '/experiments/exp-03/sections/implementation' },
        ],
        published: true,
      },
      {
        id: 'ds-resource-documentation',
        title: 'Reference Documentation',
        description: 'Public documentation for the libraries used in the laboratory.',
        icon: 'fileText',
        items: [
          { label: 'pandas', url: 'https://pandas.pydata.org/docs/' },
          { label: 'scikit-learn', url: 'https://scikit-learn.org/stable/' },
          { label: 'Matplotlib', url: 'https://matplotlib.org/stable/' },
          { label: 'vaderSentiment', url: 'https://github.com/cjhutto/vaderSentiment' },
          { label: 'Jupyter', url: 'https://jupyter.org/install' },
        ],
        published: true,
      },
      {
        id: 'ds-resource-youtube',
        title: 'YouTube References',
        description: "Experiment videos linked from each experiment's overview page.",
        icon: 'youtube',
        items: [
          { label: 'Experiment 01 - EDA', url: '/experiments/exp-01/overview' },
          { label: 'Experiment 02 - Regression', url: '/experiments/exp-02/overview' },
          { label: 'Experiment 03 - Visualisation', url: '/experiments/exp-03/overview' },
        ],
        published: true,
      },
    ],
    lab: [
      {
        id: 'ds-lab-location',
        title: 'Location',
        description: 'Sankararamam, Nellore, Andhra Pradesh, India',
        icon: 'mapPin',
        type: 'Campus',
        published: true,
      },
      {
        id: 'ds-lab-subject-code',
        title: 'Subject Code',
        description: '2205102006',
        icon: 'fileText',
        type: 'Course code',
        published: true,
      },
      {
        id: 'ds-lab-how-to-use',
        title: 'How to use the portal',
        description: 'A short guide to moving through the laboratory.',
        icon: 'book',
        items: [
          { label: 'Browse experiments in the horizontal carousel on the home page.' },
          { label: 'Open any experiment to read its overview, dataset and sections.' },
          { label: "Watch each part's video, read the code and study the captured result." },
          { label: 'Download notebooks and datasets from the experiment overview page.' },
          { label: 'Visit Modules for teaching material and file downloads.' },
        ],
        published: true,
      },
      {
        id: 'ds-lab-tech-stack',
        title: 'Tech stack',
        description: 'The tools this portal is built from.',
        icon: 'code',
        items: [
          { label: 'React 18 with Vite' },
          { label: 'React Router for client-side navigation' },
          { label: 'Supabase for content storage' },
          { label: 'PrismJS for code syntax highlighting' },
          { label: 'Pyodide for browser-based Python execution' },
        ],
        published: true,
      },
    ],
  },
}
