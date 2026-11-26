/**
 * Verified profile & engineering catalog for Snehashis Aich.
 * Grounded strictly in github.com/snehashis1620, Sneha16/serun.py, and confirmed user inputs.
 */
window.SNEHASHIS_DATA = {
  personal: {
    name: "Snehashis Aich",
    firstName: "SNEHASHIS",
    handle: "@snehashis1620",
    positioning: "Aspiring Software Developer",
    degree: "B.Tech in CSE (Artificial Intelligence)",
    institution: "GIFT Autonomous, Bhubaneswar",
    period: "2024 – 2028",
    location: "Bhubaneswar, Odisha, India",
    email: "snehashisaich7@gmail.com",
    portrait: "assets/portrait.png",
    portraitFallback: "https://avatars.githubusercontent.com/u/276824643?v=4",
    quote: "Data is the new oil, but only if you can refine it.",
    heroIntro:
      "B.Tech CSE (Artificial Intelligence) student at GIFT Autonomous, Bhubaneswar. Crafting Python systems, ML data pipelines, and responsive full-stack web experiences.",
    aboutLead:
      "I bridge foundational computer science with applied machine learning and full-stack software engineering — turning raw data and complex workflows into resilient, human-centered systems.",
    aboutBody:
      "Currently pursuing my B.Tech in Computer Science & Engineering (Artificial Intelligence) at GIFT Autonomous, Bhubaneswar (2024–2028) with coursework spanning Design & Analysis of Algorithms and Digital Signal Processing. My engineering progression moves from C, C++, and Java foundations into Python data analytics, Scikit-Learn modeling, and interactive React and Node.js applications — alongside visual design in Figma and Blender.",
    coursework: [
      "Design & Analysis of Algorithms",
      "Digital Signal Processing",
      "Artificial Intelligence & Machine Learning",
      "Full-Stack Web Engineering"
    ],
    interests: [
      "Software Development",
      "Artificial Intelligence",
      "Web Development",
      "Python & Programming",
      "Emerging Technologies"
    ]
  },

  heroCards: [
    {
      caption: "Systems & Backend",
      title: "Zero-dependency Python & SQLite architecture."
    },
    {
      caption: "AI & Data Pipelines",
      title: "EDA, Scikit-Learn & Power BI analytics."
    },
    {
      caption: "Frontend & Craft",
      title: "Interactive WebGL, React & Figma design."
    }
  ],

  /* Strictly verified facts — no invented metrics or percentages */
  stats: [
    { value: 4, suffix: "", pad: true, label: "Public GitHub Repos" },
    { value: 3, suffix: "", pad: true, label: "Core Systems Built" },
    { value: 2024, suffix: "", pad: false, label: "SIH Project Year" },
    { value: 2028, suffix: "", pad: false, label: "B.Tech Graduating Class" }
  ],

  skills: [
    {
      num: "01",
      category: "Programming",
      tagline: "Core systems, scripting & computational foundations.",
      items: ["Python", "JavaScript (ES6+)", "C", "C++", "Java", "R", "PowerShell", "HTML5", "CSS3"]
    },
    {
      num: "02",
      category: "Frontend Development",
      tagline: "Responsive UI engineering & component architectures.",
      items: ["React", "Next.js", "Angular", "React Native", "Tailwind CSS", "Bootstrap"]
    },
    {
      num: "03",
      category: "Backend Development",
      tagline: "Server logic, API design & web frameworks.",
      items: ["Node.js", "Express", "Django", "Spring", "GraphQL", "Python HTTP Server"]
    },
    {
      num: "04",
      category: "Database Technologies",
      tagline: "Relational schemas, document stores & embedded storage.",
      items: ["SQLite", "MySQL", "MongoDB", "Microsoft SQL Server"]
    },
    {
      num: "05",
      category: "AI & Machine Learning",
      tagline: "Exploratory analysis, modeling & visual intelligence.",
      items: [
        "Scikit-Learn",
        "TensorFlow",
        "PyTorch",
        "Pandas",
        "NumPy",
        "SciPy",
        "Matplotlib",
        "Plotly",
        "Power BI",
        "Jupyter"
      ]
    },
    {
      num: "06",
      category: "Development Tools",
      tagline: "Version control, cloud deployment, QA & creative tooling.",
      items: [
        "Git & GitHub",
        "VS Code",
        "Google Cloud (GCP)",
        "Netlify",
        "Cloudflare",
        "Linux",
        "Arduino",
        "Jest",
        "Selenium",
        "Figma",
        "Blender",
        "Photoshop"
      ]
    }
  ],

  projects: [
    {
      id: "gymflow",
      index: "01 / 03",
      title: "GYMFLOW 360",
      subtitle: "Zero-Dependency Gym Management System",
      category: "Python · Full-Stack",
      filterGroup: "python",
      year: "2026",
      badge: "Public Repo · Sneha16",
      repoStatus: "Live Public Code",
      shortDesc:
        "1,029-line Python standard library + SQLite gym operations platform with PBKDF2 auth, billing, attendance streaks, class waitlists & Ctrl+K search.",
      description:
        "Built in pure Python 3 standard library and SQLite (serun.py) without external pip packages. Implements ThreadingHTTPServer concurrency, PBKDF2-HMAC-SHA256 password hashing, CSRF protection, origin validation, role-based portals (admin & member), membership billing, trainer capacity & class waitlist promotion, workout logs, body metrics, and audit logging.",
      tags: ["Python 3", "SQLite", "ThreadingHTTPServer", "PBKDF2", "HTML5 / CSS3"],
      highlights: [
        "1,029 lines of self-contained Python stdlib code in snehashis1620/Sneha16",
        "PBKDF2-HMAC-SHA256 (200k iterations) auth, HttpOnly cookies & CSRF verification",
        "Automated class waitlist promotion, attendance streak tracking & XP progression",
        "Admin insights, invoicing, equipment maintenance logs & Ctrl+K quick command palette"
      ],
      repoUrl: "https://github.com/snehashis1620/Sneha16",
      repoLabel: "View Sneha16 Repository",
      liveUrl: null,
      accent: "#e0231c",
      glow: { gx: "72%", gy: "26%", gc1: "rgba(255,112,84,0.52)", gc2: "rgba(224,35,28,0.22)" },
      diagramType: "gymflow"
    },
    {
      id: "mediqueue",
      index: "02 / 03",
      title: "MediQueue",
      subtitle: "Healthcare Appointment & Queue System",
      category: "Web App · SIH 2024",
      filterGroup: "web",
      year: "2024",
      badge: "SIH 2024 · README Featured",
      repoStatus: "Documented in Profile README (Code Private/Unpublished)",
      shortDesc:
        "Healthcare appointment management web platform built for Smart India Hackathon 2024 across five interconnected vanilla JS pages.",
      description:
        "Designed and built for Smart India Hackathon 2024 to streamline outpatient appointment booking and reduce hospital queue congestion. Implemented in HTML, CSS, and vanilla JavaScript with a localStorage-backed mock database coordinating workflows across five interconnected pages.",
      tags: ["HTML5", "CSS3", "JavaScript", "localStorage", "SIH 2024"],
      highlights: [
        "Engineered specifically for Smart India Hackathon 2024 healthcare queue challenges",
        "Implemented across five interconnected pages with zero framework overhead",
        "Client-side state persistence using a localStorage mock database",
        "Featured project on Snehashis's official GitHub profile README"
      ],
      repoUrl: "https://github.com/snehashis1620/snehashis1620#readme",
      repoLabel: "View README Documentation",
      liveUrl: null,
      accent: "#ff5a3c",
      glow: { gx: "64%", gy: "48%", gc1: "rgba(255,176,110,0.56)", gc2: "rgba(224,84,38,0.24)" },
      diagramType: "mediqueue"
    },
    {
      id: "analytics",
      index: "03 / 03",
      title: "Student Analytics",
      subtitle: "End-to-End ML & Power BI Pipeline",
      category: "Data Science · ML",
      filterGroup: "ai",
      year: "2024",
      badge: "ML Pipeline · README Featured",
      repoStatus: "Documented in Profile README (Code Private/Unpublished)",
      shortDesc:
        "Python data cleaning, EDA, Logistic Regression modeling & Power BI executive dashboard paired with a 27-page technical report.",
      description:
        "End-to-end data analytics and machine learning workflow built to analyze and predict student performance outcomes. Covers synthetic dataset generation, missing-value handling, categorical encoding, exploratory correlation analysis, Logistic Regression classification, model evaluation metrics, and an interactive Power BI dashboard.",
      tags: ["Python", "Pandas", "NumPy", "Scikit-Learn", "Jupyter", "Power BI"],
      highlights: [
        "Full data cleaning pipeline: missing-value handling, dtype normalization & feature encoding",
        "Exploratory data analysis (EDA) with distributions, correlations & group comparisons",
        "Logistic Regression model evaluated via accuracy, precision, recall, F1 & confusion matrix",
        "Packaged with an interactive Power BI dashboard and 27-page submission report"
      ],
      repoUrl: "https://github.com/snehashis1620/snehashis1620#readme",
      repoLabel: "View README Documentation",
      liveUrl: null,
      accent: "#5b9bf6",
      glow: { gx: "48%", gy: "22%", gc1: "rgba(130,178,255,0.48)", gc2: "rgba(91,155,246,0.20)" },
      diagramType: "analytics"
    }
  ],

  githubRepos: [
    {
      name: "Sneha16",
      language: "Python",
      desc: "Contains GYMFLOW 360 (serun.py) — 1,029-line zero-dependency Python & SQLite application.",
      url: "https://github.com/snehashis1620/Sneha16"
    },
    {
      name: "snehashis1620",
      language: "Markdown / Automation",
      desc: "GitHub profile README detailing tech stack, MediQueue, Student Performance Analytics & learning path.",
      url: "https://github.com/snehashis1620/snehashis1620"
    },
    {
      name: "snehashis2016",
      language: "Documentation",
      desc: "Second public repository documenting early portfolio and project architecture.",
      url: "https://github.com/snehashis1620/snehashis2016"
    },
    {
      name: "snehashis1820",
      language: "Repository",
      desc: "Third public repository in the @snehashis1620 GitHub workspace.",
      url: "https://github.com/snehashis1620/snehashis1820"
    }
  ],

  timeline: [
    {
      period: "2024 – 2028",
      role: "B.Tech — CSE (Artificial Intelligence)",
      institution: "GIFT Autonomous, Bhubaneswar",
      badge: "Academic Degree",
      details:
        "Pursuing Bachelor of Technology in Computer Science & Engineering with specialization in Artificial Intelligence. Verified coursework includes Design & Analysis of Algorithms and Digital Signal Processing."
    },
    {
      period: "2024",
      role: "Smart India Hackathon 2024 — MediQueue",
      institution: "National Hackathon Build",
      badge: "SIH 2024 Project",
      details:
        "Built MediQueue, a five-page healthcare appointment and queue management web platform using HTML, CSS, vanilla JavaScript, and localStorage to simplify hospital scheduling."
    },
    {
      period: "2024",
      role: "Data Analytics with Python — Internship",
      institution: "Verified via GitHub Profile README",
      badge: "Internship",
      details:
        "Completed a Data Analytics with Python internship executing data preprocessing, exploratory analysis, Logistic Regression modeling, and Power BI visual reporting."
    },
    {
      period: "2026",
      role: "Systems Engineering & Open Source (@snehashis1620)",
      institution: "GitHub · Pull Shark Achievement",
      badge: "Engineering Milestone",
      details:
        "Authored GYMFLOW 360 (serun.py) in Sneha16 using pure Python standard library and SQLite, and earned the GitHub Pull Shark achievement."
    }
  ],

  socials: [
    { label: "GitHub", handle: "@snehashis1620", url: "https://github.com/snehashis1620", primary: true },
    {
      label: "LinkedIn",
      handle: "snehashis-aich-341612352",
      url: "https://www.linkedin.com/in/snehashis-aich-341612352/",
      primary: true
    },
    { label: "Email", handle: "snehashisaich7@gmail.com", url: "mailto:snehashisaich7@gmail.com", primary: true },
    { label: "Behance", handle: "snehashisaich", url: "https://www.behance.net/snehashisaich", primary: false },
    { label: "Medium", handle: "@snehashisaich7", url: "https://medium.com/@snehashisaich7", primary: false },
    { label: "X / Twitter", handle: "@snehashis16t", url: "https://x.com/snehashis16t", primary: false },
    {
      label: "Stack Overflow",
      handle: "snehashis-aich",
      url: "https://stackoverflow.com/users/33076728/snehashis-aich",
      primary: false
    },
    { label: "CodePen", handle: "Snehashis-Aich", url: "https://codepen.io/Snehashis-Aich", primary: false }
  ]
};
