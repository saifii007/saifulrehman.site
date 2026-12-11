/**
 * dija.js
 * DIJA — the desktop greeting alert (typing intro + 3 prompts) and the
 * sliding carousel it opens into (Projects / Experience / Expertise).
 * Independent of the VS Code window system in os.js/ide.js, but reuses
 * PROJECTS from data.js and window.streamText from stream.js.
 */
(function () {
  "use strict";

  const alertEl = document.getElementById("dijaAlert");
  const alertClose = document.getElementById("dijaAlertClose");
  const alertMin = document.getElementById("dijaAlertMin");
  const backdrop = document.getElementById("dijaBackdrop");
  const mini = document.getElementById("dijaMini");
  const greetingText = document.getElementById("dijaGreetingText");


  const carousel = document.getElementById("dijaCarousel");
  const carouselTitle = document.getElementById("dijaCarouselTitle");
  const carouselBody = document.getElementById("dijaCarouselBody");
  const carouselBack = document.getElementById("dijaCarouselBack");

  const projectDrawer = document.getElementById("projectDrawer");
  const projectDrawerBackdrop = document.getElementById("projectDrawerBackdrop");
  const projectDrawerBody = document.getElementById("projectDrawerBody");
  const projectDrawerClose = document.getElementById("projectDrawerClose");

  if (!alertEl || typeof PROJECTS === "undefined") return;

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

  /* ---------------- Greeting typing animation ---------------- */
  const GREETING = "Hi, I am DIJA — Saif's assistant. How can I help you?";
  function startGreeting() {
    if (!greetingText) return;
    if (window.streamText) window.streamText(greetingText, GREETING, { minChunk: 1, maxChunk: 2 });
    else greetingText.textContent = GREETING;
  }
  // Waits out the boot overlay + reveal delay already used elsewhere on the
  // desktop, so the alert appears the same moment the icons do.
  setTimeout(startGreeting, prefersReducedMotion ? 300 : 2050);


  /* ---------------- DIJA chat: local-first, portfolio-grounded ---------------- */
  function installQuestionBox() {
    const form = document.getElementById("dijaChatForm");
    const input = document.getElementById("dijaChatInput");
    const messages = document.getElementById("dijaChatMessages");
    if (!form || !input || !messages || form.dataset.ready) return;
    form.dataset.ready = "true";
    const quickQuestions = [
      ["📄 Resume", "Show me Saif's resume and professional summary."],
      ["🚀 Projects", "What projects has Saif built?"],
      ["💼 Experience", "Tell me about Saif's professional experience."],
      ["🧩 Skills", "What are Saif's main skills and technologies?"],
      ["✉️ Contact", "How can I contact Saif?"]
    ];

    function addMessage(role, text) {
      const node = document.createElement("div");
      node.className = "dija-chat-message " + role;
      const copy = document.createElement("div");
      copy.className = "dija-chat-copy";
      copy.textContent = text;
      node.appendChild(copy);
      messages.appendChild(node);
      messages.scrollTop = messages.scrollHeight;
      return node;
    }

    function actionsInto(node, actions) {
      if (!actions || !actions.length) return;
      const row = document.createElement("div");
      row.className = "dija-chat-actions";
      actions.forEach(action => {
        if (action.href) {
          const link = document.createElement("a");
          link.className = "dija-chat-action";
          link.href = action.href;
          link.textContent = action.label;
          if (action.external) { link.target = "_blank"; link.rel = "noopener noreferrer"; }
          row.appendChild(link);
        } else {
          const control = document.createElement("button");
          control.type = "button";
          control.className = "dija-chat-action";
          control.textContent = action.label;
          control.dataset.dijaAction = action.action;
          if (action.id) control.dataset.id = action.id;
          row.appendChild(control);
        }
      });
      node.appendChild(row);
    }

    const section = (label, action) => ({ label, action });

    function portfolioAnswer(question) {
      const q = question.toLowerCase();
      const words = q.split(/[^a-z0-9+#.]+/).filter(w => w.length > 2);
      const matches = PROJECTS.filter(p => {
        const haystack = [p.name, p.tagline, p.description, p.categoryLabel, ...(p.tech || []), ...(p.features || [])].join(" ").toLowerCase();
        return (p.name && q.includes(p.name.toLowerCase())) || words.some(w => haystack.includes(w));
      }).slice(0, 4);

      if (/^(hi|hello|hey|good morning|good afternoon|good evening)\b/.test(q.trim())) {
        return { text: "Hello! 👋 I'm DIJA, Saif's portfolio assistant. I can walk you through his projects, experience, skills, résumé, or contact details. What would you like to explore?", actions: quickQuestions.map(x => ({ label: x[0], action: "prompt", id: x[1] })) };
      }
      if (/resume|résumé|\bcv\b|download/.test(q)) {
        return { text: "Saif's résumé covers 6+ years of software development across enterprise platforms, SaaS products, full-stack applications, and AI-enabled tooling. Open the résumé in the portfolio workspace or download the PDF from there.", actions: [section("Open résumé", "resume"), section("Contact Saif", "contact")] };
      }
      if (/contact|email|phone|whatsapp|linkedin|github|hire|reach|opportunit/.test(q)) {
        return { text: "You can reach Saif directly using the links below. He is based in Lahore, Pakistan and is open to discussing suitable opportunities.", actions: [
          { label: "Email Saif", href: "mailto:saifighourii000@gmail.com" },
          { label: "WhatsApp", href: "https://wa.me/923249705067", external: true },
          { label: "LinkedIn", href: "https://www.linkedin.com/in/saif-ul-rehman777/", external: true },
          { label: "GitHub", href: "https://github.com/saifii007", external: true },
          section("Open contact workspace", "contact")
        ] };
      }
      if (/experience|career|work history|companies|employer|worked|cedar|solvefy|eratech|sizdom|freelance/.test(q)) {
        const rows = EXPERIENCE.map(e => e.company + " — " + e.role + " (" + e.period + ")" + (e.desc ? "\n  " + e.desc : "")).join("\n");
        return { text: "Here is Saif's professional timeline:\n" + rows + "\n\nHis work spans financial technology, .NET microservices, multi-tenant POS and SaaS platforms, and Angular/React frontend development.", actions: [section("Browse full experience", "experience"), section("Explore related projects", "projects")] };
      }
      if (/skill|expertise|technology|tech stack|framework|language|database|backend|frontend/.test(q)) {
        const skillNames = EXPERTISE.map(x => x.label);
        return { text: "Saif's core toolkit includes:\n• " + skillNames.join("\n• ") + "\n\nHis strongest focus is full-stack engineering with .NET and Angular, supported by modern frontend, data, architecture, and AI integration skills.", actions: [section("Browse skills", "expertise"), section("See projects using this stack", "projects")] };
      }
      if (/project|built|portfolio|application|product|system|platform|software/.test(q) && matches.length) {
        const summary = matches.map(p => "• " + p.name + (p.tagline ? " — " + p.tagline : "") + ((p.tech || []).length ? "\n  Stack: " + p.tech.slice(0, 5).join(", ") : "")).join("\n");
        return { text: "These portfolio projects look relevant:\n" + summary + "\n\nChoose a project to open its full details in the portfolio workspace.", actions: matches.slice(0, 3).map(p => ({ label: "Open " + p.name, action: "project", id: p.id })).concat([section("Browse all projects", "projects")]) };
      }
      if (matches.length) {
        const p = matches[0];
        return { text: p.name + (p.tagline ? " — " + p.tagline + "." : ".") + "\n\n" + (p.description || "Project details are available in the portfolio.") + "\n\nTechnology: " + ((p.tech || []).join(", ") || "Not listed in the project record.") + (p.contribution ? "\nSaif's contribution: " + p.contribution : ""), actions: [{ label: "Open " + p.name, action: "project", id: p.id }, section("Browse all projects", "projects")] };
      }
      if (/about|who is saif|introduc/.test(q)) {
        return { text: "Saif Ul Rehman is a software engineer focused on .NET, Angular, scalable platforms, and AI-powered experiences. His portfolio includes enterprise systems, SaaS products, open-source work, and independent client projects.", actions: [section("View résumé", "resume"), section("Explore projects", "projects"), section("View experience", "experience")] };
      }
      return null;
    }

    function systemContext() {
      const projectContext = PROJECTS.map(p => p.name + ": " + (p.tagline || "") + "; " + (p.description || "") + "; stack " + (p.tech || []).join(", ")).join("\n");
      const experienceContext = EXPERIENCE.map(e => e.company + ": " + e.role + ", " + e.period + ". " + e.desc).join("\n");
      return "You are DIJA, Saif Ul Rehman's portfolio assistant. Answer only from the facts below and never invent details.\nSkills: " + EXPERTISE.map(x => x.label).join(", ") + "\nExperience:\n" + experienceContext + "\nProjects:\n" + projectContext;
    }

    async function optionalAI(question) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      try {
        const prompt = systemContext() + "\n\nVisitor: " + question + "\nDIJA:";
        const response = await fetch("https://text.pollinations.ai/" + encodeURIComponent(prompt), { headers: { Accept: "text/plain" }, cache: "no-store", signal: controller.signal });
        if (!response.ok) return "";
        const answer = (await response.text()).trim();
        return answer && answer.length < 5000 ? answer : "";
      } catch (_) {
        return "";
      } finally {
        clearTimeout(timeout);
      }
    }

    function runAction(action, id) {
      if (action === "prompt") { input.value = id || ""; form.requestSubmit(); return; }
      if (action === "project") {
        if (typeof window.osOpenWindow === "function") window.osOpenWindow();
        if (typeof window.ideOpenFile === "function") window.ideOpenFile(id);
        return;
      }
      if (action === "resume" || action === "contact") {
        if (typeof window.osOpenWindow === "function") window.osOpenWindow();
        if (typeof window.ideOpenFile === "function") window.ideOpenFile(action);
        return;
      }
      if (["projects", "experience", "expertise"].includes(action) && typeof window.dijaOpenSection === "function") window.dijaOpenSection(action);
    }

    form.addEventListener("submit", async event => {
      event.preventDefault();
      const question = input.value.trim();
      if (!question) return;
      addMessage("user", question);
      input.value = "";
      input.style.height = "auto";
      const button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      const pending = addMessage("assistant", "Checking Saif's portfolio…");
      const local = portfolioAnswer(question);
      if (local) {
        pending.querySelector(".dija-chat-copy").textContent = local.text;
        actionsInto(pending, local.actions);
      } else {
        const enhanced = await optionalAI(question);
        const answer = enhanced || "I can help with Saif's projects, professional experience, skills, résumé, and contact details. Try one of the topics below to explore verified information.";
        pending.querySelector(".dija-chat-copy").textContent = answer;
        actionsInto(pending, quickQuestions.map(x => ({ label: x[0], action: "prompt", id: x[1] })));
      }
      button.disabled = false;
      messages.scrollTop = messages.scrollHeight;
      input.focus();
    });

    input.addEventListener("input", () => { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 120) + "px"; });
    input.addEventListener("keydown", event => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); form.requestSubmit(); } });
    messages.addEventListener("click", event => {
      const prompt = event.target.closest("[data-prompt]");
      if (prompt) { input.value = prompt.dataset.prompt || ""; form.requestSubmit(); return; }
      const action = event.target.closest("[data-dija-action]");
      if (action) runAction(action.dataset.dijaAction, action.dataset.id);
    });
  }

  installQuestionBox();

  /* ---------------- Open / minimize / close ---------------- */
  function showAlert() {
    alertEl.hidden = false;
    backdrop.hidden = false;
    mini.hidden = true;
  }

  function minimizeAlert() {
    alertEl.hidden = true;
    backdrop.hidden = true;
    mini.hidden = false;
  }

  function dismissAlert() {
    alertEl.hidden = true;
    backdrop.hidden = true;
    mini.hidden = true;
  }

  if (alertMin) alertMin.addEventListener("click", minimizeAlert);
  if (alertClose) alertClose.addEventListener("click", dismissAlert);
  if (backdrop) backdrop.addEventListener("click", minimizeAlert);
  if (mini) mini.addEventListener("click", showAlert);

  /* ---------------- Experience + expertise data ---------------- */
  const EXPERIENCE = [
    { initials: "CF", color: "#2f6f4f", company: "Cedar Financial", role: "Senior Software Engineer", period: "Mar 2026 – Present", desc: "Designing and developing financial technology systems with .NET, Angular, secure APIs, and SQL/NoSQL workflows — enterprise modules, system design, AI-powered application patterns, and MCP server concepts." },
    { initials: "SF", color: "#2b5f8a", company: "Solvefy", role: "Software Engineer", period: "May 2025 – Apr 2026", desc: "Led the NokNok microservices platform, PMS, and an AI interview assistant." },
    { initials: "DC", color: "#8a6a32", company: "Direct Client (Freelance)", role: "Developer", period: "Jan 2025 – Aug 2025", desc: "Delivered a Clinic Management System and a Stock Management System for direct clients." },
    { initials: "ET", color: "#8a4f2b", company: "EraTech", role: "Software Engineer", period: "Oct 2022 – May 2025", desc: "Built and optimized the BLOCKPOS, ECOM, QSR, and DailyBook multi-tenant SaaS POS suite." },
    { initials: "SZ", color: "#5a3a8a", company: "Sizdom Technologies", role: "Frontend Developer", period: "Sep 2021 – Oct 2022", desc: "Hands-on Angular and React work — building and optimizing user interfaces, improving performance and responsiveness, and collaborating with backend teams on API integration." },
  ];

  const EXPERTISE = [
    { label: ".NET / ASP.NET Core", img: "assets/images/tech/dotnet.png" },
    { label: "Angular", img: "assets/images/tech/angular.png" },
    { label: "React", img: "assets/images/tech/react.webp" },
    { label: "TypeScript", img: "assets/images/tech/typescript.png" },
    { label: "JavaScript", img: "assets/images/tech/javascript.png" },
    { label: "HTML5", icon: "🧡" },
    { label: "CSS3", icon: "🎨" },
    { label: "Bootstrap", icon: "🅱️" },
    { label: "SQL Server", img: "assets/images/tech/sql.png" },
    { label: "MongoDB", img: "assets/images/tech/mongo.webp" },
    { label: "ASP.NET Zero", img: "assets/images/tech/aspnetzero.png" },
    { label: "Docker", icon: "🐳" },
    { label: "Redis", icon: "⚡" },
    { label: "Model Context Protocol", icon: "🔌" },
    { label: "Agentic AI / LLM", icon: "🤖" },
    { label: "Microservices", icon: "🧱" },
    { label: "Monolithic Architecture", icon: "🏛️" },
    { label: "System Architecture", icon: "🏗️" },
    { label: "REST APIs", icon: "🔗" },
    { label: "CI/CD", icon: "🚀" },
  ];

  /* ---------------- Panel builders ---------------- */
  function projectAppMarkup(p) {
    const image = p.image
      ? `<img src="${esc(p.image)}" alt="" loading="lazy" onerror="this.hidden=true; this.parentElement.classList.add('is-fallback'); this.nextElementSibling.hidden=false;" />`
      : "";
    return `<button class="dija-project-app-card" type="button" data-id="${esc(p.id)}" aria-label="Open ${esc(p.name)} project">
      <span class="dija-project-app-icon">
        ${image}
        <span class="dija-project-app-fallback" ${p.image ? "hidden" : ""}>${esc(p.icon || "📦")}</span>
      </span>
      <span class="dija-project-app-name">${esc(p.name)}</span>
      <span class="dija-project-app-tagline">${esc(p.tagline || p.categoryLabel || "Software project")}</span>
      <span class="dija-project-app-tags">${(p.tech || []).slice(0, 4).map((t) => `<span>${esc(t)}</span>`).join("")}</span>
      <span class="dija-project-app-open">Open project <span aria-hidden="true">↗</span></span>
    </button>`;
  }

  function buildProjectsPanel() {
    const panel = document.createElement("div");
    panel.className = "dija-panel dija-project-app-grid";
    panel.innerHTML = `<p class="dija-project-app-hint">Choose a project application to open its workspace on the desktop.</p>` + PROJECTS.map(projectAppMarkup).join("");
    panel.addEventListener("click", (e) => {
      const app = e.target.closest(".dija-project-app-card");
      if (!app) return;
      const id = app.dataset.id;
      closeCarousel();
      if (typeof window.osOpenWindow === "function") window.osOpenWindow();
      if (typeof window.ideOpenFile === "function") window.ideOpenFile(id);
    });
    return panel;
  }

  /* ---------------- Project detail drawer ---------------- */
  function projectDrawerMarkup(p) {
    const thumb = p.image
      ? `<div class="project-drawer-thumb-card">
          <div class="project-drawer-thumb-dots">
            <span class="win-dot win-dot-red"></span>
            <span class="win-dot win-dot-yellow"></span>
            <span class="win-dot win-dot-green"></span>
          </div>
          <div class="project-drawer-thumb"><img src="${p.image}" alt="${esc(p.name)} screenshot" loading="lazy" /></div>
        </div>`
      : "";
    const links = [];
    if (p.demo) links.push(`<a href="${p.demo}" target="_blank" rel="noopener noreferrer">Live Demo ↗</a>`);
    if (p.github) links.push(`<a href="${p.github}" target="_blank" rel="noopener noreferrer">Source ↗</a>`);
    if (p.npm) links.push(`<a href="${p.npm}" target="_blank" rel="noopener noreferrer">npm ↗</a>`);

    return `${thumb}
      <div class="project-drawer-scroll">
        <div class="project-drawer-name">${esc(p.name)}</div>
        <div class="project-drawer-tagline">${esc(p.tagline || "")}</div>
        <div class="dija-project-tags">${(p.tech || []).map((t) => `<span class="dija-project-tag">${esc(t)}</span>`).join("")}</div>
        <div class="dija-project-detail-inner">
          <h4>Overview</h4>
          <p>${esc(p.description || "")}</p>
          ${p.features && p.features.length ? `<h4>Key Features</h4><ul>${p.features.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>` : ""}
          ${links.length ? `<div class="dija-project-detail-links">${links.join("")}</div>` : ""}
        </div>
        <div class="project-drawer-nav">
          <button type="button" class="preview-btn is-primary" id="projectDrawerNext">Next Project →</button>
        </div>
      </div>`;
  }

  function openProjectDrawer(id) {
    if (!projectDrawer) return;
    const idx = PROJECTS.findIndex((p) => p.id === id);
    if (idx === -1) return;
    const p = PROJECTS[idx];

    projectDrawerBody.innerHTML = projectDrawerMarkup(p);
    const nextBtn = document.getElementById("projectDrawerNext");
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        const next = PROJECTS[(idx + 1) % PROJECTS.length];
        openProjectDrawer(next.id);
      });
    }

    projectDrawer.hidden = false;
    projectDrawerBackdrop.hidden = false;
    void projectDrawer.offsetWidth;
    projectDrawer.classList.add("is-open");
    const scrollArea = projectDrawerBody.querySelector(".project-drawer-scroll");
    if (scrollArea) scrollArea.scrollTop = 0;
  }

  function closeProjectDrawer() {
    projectDrawer.classList.remove("is-open");
    projectDrawerBackdrop.hidden = true;
    setTimeout(() => {
      projectDrawer.hidden = true;
    }, prefersReducedMotion ? 0 : 320);
  }

  if (projectDrawerClose) projectDrawerClose.addEventListener("click", closeProjectDrawer);
  if (projectDrawerBackdrop) projectDrawerBackdrop.addEventListener("click", closeProjectDrawer);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && projectDrawer && projectDrawer.classList.contains("is-open")) closeProjectDrawer();
  });

  function buildExperiencePanel() {
    const panel = document.createElement("div");
    panel.className = "dija-panel";
    panel.innerHTML = EXPERIENCE.map(
      (e) => `<div class="dija-exp-row">
        <div class="dija-exp-logo" style="background:${e.color}">${e.initials}</div>
        <div>
          <div class="dija-exp-role">${esc(e.role)}</div>
          <div class="dija-exp-company">${esc(e.company)}</div>
          <div class="dija-exp-period">${esc(e.period)}</div>
          <p class="dija-exp-desc">${esc(e.desc)}</p>
        </div>
      </div>`
    ).join("");
    return panel;
  }

  function buildExpertisePanel() {
    const panel = document.createElement("div");
    panel.className = "dija-panel";
    const grid = document.createElement("div");
    grid.className = "dija-expertise-grid";
    grid.innerHTML = EXPERTISE.map(
      (x) => `<div class="dija-expertise-tile">
        <div class="dija-expertise-icon">${x.img ? `<img src="${x.img}" alt="" />` : x.icon}</div>
        <div class="dija-expertise-label">${esc(x.label)}</div>
      </div>`
    ).join("");
    panel.appendChild(grid);
    return panel;
  }

  const PANELS = {
    projects: { title: "Projects", build: buildProjectsPanel },
    experience: { title: "Experience", build: buildExperiencePanel },
    expertise: { title: "Expertise", build: buildExpertisePanel },
  };

  /* ---------------- Carousel open/close ---------------- */
  function openCarousel(topic) {
    const panel = PANELS[topic];
    if (!panel) return;
    carouselTitle.textContent = panel.title;
    carouselBody.innerHTML = "";
    carouselBody.appendChild(panel.build());
    carousel.classList.add("is-sidepanel");

    carousel.hidden = false;
    void carousel.offsetWidth;
    carousel.classList.add("is-open");
    // Moving to "the next step" auto-minimizes DIJA to the corner launcher
    // rather than just hiding it — clicking the robot later reopens it.
    minimizeAlert();
  }

  function closeCarousel() {
    carousel.classList.remove("is-open");
    setTimeout(() => {
      carousel.hidden = true;
    }, prefersReducedMotion ? 0 : 340);
  }

  // Shared router for the four taskbar apps.
  window.dijaOpenSection = function (action) {
    if (action === "projects") {
      openCarousel("projects");
      return;
    }
    if (action === "experience" || action === "expertise") {
      openCarousel(action);
      return;
    }
    if (action === "explore") {
      closeCarousel();
      minimizeAlert();
      if (typeof window.osOpenWindow === "function") window.osOpenWindow();
      if (typeof window.ideOpenFile === "function") window.ideOpenFile("about");
    }
  };

  const navApps = document.getElementById("taskbarPinned");
  if (navApps) navApps.addEventListener("click", event => {
    const app = event.target.closest("[data-nav-action]");
    if (!app) return;
    const action = app.dataset.navAction;
    if (window.dijaOpenSection) window.dijaOpenSection(action);
  });

  if (carouselBack) carouselBack.addEventListener("click", closeCarousel);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && carousel.classList.contains("is-open")) closeCarousel();
  });
})();
