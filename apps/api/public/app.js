(() => {
  const appEl = document.getElementById("app");
  const brandBtn = document.getElementById("brand-btn");
  const devBtn = document.getElementById("dev-btn");
  const logoutBtn = document.getElementById("logout-btn");

  function loadProgressStats() {
    try {
      const raw = localStorage.getItem("nalarin_duo_stats");
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed.xp === "number") return parsed;
    } catch {
      // Ignore storage failures.
    }
    return { xp: 0, streak: 1, lastDate: "" };
  }

  function addXp(amount) {
    const today = new Date().toISOString().slice(0, 10);
    const stats = loadProgressStats();
    let streak = stats.streak || 1;
    if (stats.lastDate && stats.lastDate !== today) {
      const diff =
        (new Date(today).getTime() - new Date(stats.lastDate).getTime()) /
        86_400_000;
      streak = diff <= 1.5 ? streak + 1 : 1;
    }
    const next = { xp: stats.xp + amount, streak, lastDate: today };
    try {
      localStorage.setItem("nalarin_duo_stats", JSON.stringify(next));
    } catch {
      // Ignore storage failures.
    }
    return next;
  }

  const state = {
    user: null,
    view: "loading", // auth | home | curriculum | lesson | dev
    authMode: "signin", // signin | signup
    curricula: [],
    activeCurriculum: null,
    activeModuleId: null,
    lessonStep: 0,
    stepDir: "next",
    joyPulse: false,
    flippedCards: {},
    visitedSteps: {},
    authDemoFlipped: false,
    hearts: 3,
    lessonXp: 0,
    quizSelected: {},
    quizChecked: {},
    topicDraft: "",
    level: "pemula",
    busy: false,
    error: "",
    devHealth: null,
  };

  function vibrate(pattern) {
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch {
      // Ignore unsupported devices.
    }
  }

  function playTone(kind) {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const now = ctx.currentTime;
      const notes =
        kind === "ok"
          ? [523.25, 659.25, 783.99]
          : kind === "finish"
            ? [523.25, 659.25, 783.99, 1046.5]
            : [220, 185];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = kind === "bad" ? "triangle" : "sine";
        osc.frequency.setValueAtTime(freq, now + i * 0.07);
        gain.gain.setValueAtTime(0.0001, now + i * 0.07);
        gain.gain.exponentialRampToValueAtTime(0.09, now + i * 0.07 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.07 + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.07);
        osc.stop(now + i * 0.07 + 0.24);
      });
    } catch {
      // Ignore autoplay restrictions.
    }
  }

  function launchJoyEffect(label) {
    vibrate([18, 28, 40]);
    playTone(label === "finish" ? "finish" : "ok");

    if (label && label !== "finish") {
      const pill = el("div", { class: "xp-burst", text: label });
      document.body.appendChild(pill);
      setTimeout(() => pill.remove(), 980);
    }

    const colors = ["#34c759", "#007aff", "#5856d6", "#ffcc00", "#ff2d55"];
    for (let i = 0; i < 16; i += 1) {
      const angle = (Math.PI * 2 * i) / 16 + (Math.random() - 0.5) * 0.35;
      const dist = 65 + Math.random() * 85;
      const dot = el("div", { class: "sparkle-dot" });
      dot.style.background = colors[i % colors.length];
      dot.style.setProperty("--dx", `${Math.round(Math.cos(angle) * dist)}px`);
      dot.style.setProperty("--dy", `${Math.round(Math.sin(angle) * dist)}px`);
      document.body.appendChild(dot);
      setTimeout(() => dot.remove(), 820);
    }
  }

  // Remembers previous pill thumb position per group for liquid glass glide.
  const pillMemory = {};

  function makeLiquidPills(groupId, options, activeValue, onSelect) {
    const thumb = el("div", { class: "pill-thumb", "aria-hidden": "true" });
    const buttons = options.map((opt) =>
      el("button", {
        type: "button",
        class: `pill ${activeValue === opt.value ? "active" : ""}`,
        text: opt.label,
        onClick: () => {
          if (activeValue === opt.value) return;
          const prevBtn = buttons.find((b) => b.classList.contains("active"));
          if (prevBtn) {
            pillMemory[groupId] = {
              left: prevBtn.offsetLeft,
              width: prevBtn.offsetWidth,
            };
          }
          onSelect(opt.value);
        },
      }),
    );

    const group = el("div", { class: "pill-group" }, [thumb, ...buttons]);

    requestAnimationFrame(() => {
      const activeIdx = options.findIndex((o) => o.value === activeValue);
      const target = buttons[Math.max(0, activeIdx)];
      if (!target) return;
      const nextLeft = target.offsetLeft;
      const nextWidth = target.offsetWidth;
      const prev = pillMemory[groupId];

      if (prev && (prev.left !== nextLeft || prev.width !== nextWidth)) {
        thumb.style.transition = "none";
        thumb.style.width = `${prev.width}px`;
        thumb.style.transform = `translate3d(${prev.left}px, 0, 0)`;
        void thumb.offsetWidth; // Force reflow before spring glide.
        thumb.style.transition = "";
      } else {
        thumb.style.transition = "none";
      }

      thumb.style.width = `${nextWidth}px`;
      thumb.style.transform = `translate3d(${nextLeft}px, 0, 0)`;
      pillMemory[groupId] = { left: nextLeft, width: nextWidth };
    });

    return group;
  }

  const LATEX_SYMBOLS = {
    times: "×",
    cdot: "·",
    bullet: "•",
    star: "⋆",
    div: "÷",
    pm: "±",
    mp: "∓",
    leq: "≤",
    le: "≤",
    geq: "≥",
    ge: "≥",
    neq: "≠",
    ne: "≠",
    approx: "≈",
    simeq: "≃",
    cong: "≅",
    sim: "∼",
    propto: "∝",
    equiv: "≡",
    infty: "∞",
    pi: "π",
    Pi: "Π",
    theta: "θ",
    Theta: "Θ",
    alpha: "α",
    beta: "β",
    gamma: "γ",
    Gamma: "Γ",
    delta: "δ",
    Delta: "Δ",
    epsilon: "ε",
    varepsilon: "ε",
    zeta: "ζ",
    eta: "η",
    iota: "ι",
    kappa: "κ",
    lambda: "λ",
    Lambda: "Λ",
    mu: "μ",
    nu: "ν",
    xi: "ξ",
    Xi: "Ξ",
    rho: "ρ",
    sigma: "σ",
    Sigma: "Σ",
    tau: "τ",
    upsilon: "υ",
    phi: "φ",
    varphi: "φ",
    Phi: "Φ",
    chi: "χ",
    psi: "ψ",
    Psi: "Ψ",
    omega: "ω",
    Omega: "Ω",
    sum: "∑",
    prod: "∏",
    int: "∫",
    oint: "∮",
    partial: "∂",
    nabla: "∇",
    hbar: "ℏ",
    ell: "ℓ",
    rightarrow: "→",
    to: "→",
    leftarrow: "←",
    leftrightarrow: "↔",
    Rightarrow: "⇒",
    implies: "⇒",
    Leftarrow: "⇐",
    Leftrightarrow: "⇔",
    iff: "⇔",
    rightleftharpoons: "⇌",
    uparrow: "↑",
    downarrow: "↓",
    degree: "°",
    circ: "°",
    in: "∈",
    notin: "∉",
    subset: "⊂",
    subseteq: "⊆",
    supset: "⊃",
    supseteq: "⊇",
    cup: "∪",
    cap: "∩",
    emptyset: "∅",
    varnothing: "∅",
    setminus: "∖",
    forall: "∀",
    exists: "∃",
    neg: "¬",
    lnot: "¬",
    wedge: "∧",
    land: "∧",
    vee: "∨",
    lor: "∨",
    therefore: "∴",
    because: "∵",
    angle: "∠",
    triangle: "△",
    perp: "⊥",
    parallel: "∥",
    dots: "…",
    ldots: "…",
    cdots: "⋯",
    vdots: "⋮",
  };

  const MATH_FUNCS = new Set([
    "sin",
    "cos",
    "tan",
    "csc",
    "sec",
    "cot",
    "arcsin",
    "arccos",
    "arctan",
    "sinh",
    "cosh",
    "tanh",
    "log",
    "ln",
    "exp",
    "lim",
    "max",
    "min",
    "det",
    "gcd",
    "mod",
  ]);

  const BLACKBOARD = {
    R: "ℝ",
    N: "ℕ",
    Z: "ℤ",
    Q: "ℚ",
    C: "ℂ",
  };

  function readBracedGroup(str, startIdx) {
    if (str[startIdx] !== "{") {
      return { content: str[startIdx] ?? "", next: startIdx + 1 };
    }
    let depth = 0;
    let i = startIdx;
    while (i < str.length) {
      if (str[i] === "{") depth += 1;
      else if (str[i] === "}") {
        depth -= 1;
        if (depth === 0) {
          return { content: str.slice(startIdx + 1, i), next: i + 1 };
        }
      }
      i += 1;
    }
    return { content: str.slice(startIdx + 1), next: str.length };
  }

  // Renders a LaTeX/math expression into authentic textbook DOM nodes (safe, zero innerHTML).
  function renderFormulaFragment(expr) {
    const frag = document.createDocumentFragment();
    let i = 0;
    const len = expr.length;

    while (i < len) {
      const ch = expr[i];

      if (ch === "\\") {
        let j = i + 1;
        while (j < len && /[a-zA-Z]/.test(expr[j])) j += 1;
        const cmd = expr.slice(i + 1, j);
        i = j;

        if (cmd === "frac" || cmd === "dfrac" || cmd === "tfrac") {
          while (i < len && expr[i] === " ") i += 1;
          const num = readBracedGroup(expr, i);
          i = num.next;
          while (i < len && expr[i] === " ") i += 1;
          const den = readBracedGroup(expr, i);
          i = den.next;
          const frac = document.createElement("span");
          frac.className = "m-frac";
          const numEl = document.createElement("span");
          numEl.className = "m-num";
          numEl.appendChild(renderFormulaFragment(num.content));
          const denEl = document.createElement("span");
          denEl.className = "m-den";
          denEl.appendChild(renderFormulaFragment(den.content));
          frac.appendChild(numEl);
          frac.appendChild(denEl);
          frag.appendChild(frac);
          continue;
        }

        if (cmd === "sqrt") {
          while (i < len && expr[i] === " ") i += 1;
          const body = readBracedGroup(expr, i);
          i = body.next;
          const wrap = document.createElement("span");
          wrap.className = "m-sqrt";
          const rad = document.createElement("span");
          rad.className = "m-rad";
          rad.textContent = "√";
          const radBody = document.createElement("span");
          radBody.className = "m-radicand";
          radBody.appendChild(renderFormulaFragment(body.content));
          wrap.appendChild(rad);
          wrap.appendChild(radBody);
          frag.appendChild(wrap);
          continue;
        }

        if (cmd === "left" || cmd === "right") continue;

        if (cmd === "text" || cmd === "mathrm" || cmd === "mathbf") {
          while (i < len && expr[i] === " ") i += 1;
          const grp = readBracedGroup(expr, i);
          i = grp.next;
          frag.appendChild(document.createTextNode(grp.content));
          continue;
        }

        if (cmd === "mathbb") {
          while (i < len && expr[i] === " ") i += 1;
          const grp = readBracedGroup(expr, i);
          i = grp.next;
          frag.appendChild(
            document.createTextNode(BLACKBOARD[grp.content] ?? grp.content),
          );
          continue;
        }

        if (cmd === "vec") {
          while (i < len && expr[i] === " ") i += 1;
          const grp = readBracedGroup(expr, i);
          i = grp.next;
          const v = document.createElement("span");
          v.className = "m-vec";
          v.appendChild(renderFormulaFragment(grp.content));
          frag.appendChild(v);
          continue;
        }

        if (cmd === "bar" || cmd === "overline") {
          while (i < len && expr[i] === " ") i += 1;
          const grp = readBracedGroup(expr, i);
          i = grp.next;
          const ov = document.createElement("span");
          ov.className = "m-over";
          ov.appendChild(renderFormulaFragment(grp.content));
          frag.appendChild(ov);
          continue;
        }

        if (MATH_FUNCS.has(cmd)) {
          const fn = document.createElement("span");
          fn.className = "m-func";
          fn.textContent = cmd;
          frag.appendChild(fn);
          continue;
        }

        if (LATEX_SYMBOLS[cmd]) {
          const sym = document.createElement("span");
          sym.className = /[=<>≤≥≠≈±×÷→←↔⇒]/.test(LATEX_SYMBOLS[cmd])
            ? "m-op"
            : "";
          sym.textContent = LATEX_SYMBOLS[cmd];
          frag.appendChild(sym);
          continue;
        }

        if (cmd) {
          frag.appendChild(document.createTextNode(cmd));
        } else if (i < len) {
          frag.appendChild(document.createTextNode(expr[i]));
          i += 1;
        }
        continue;
      }

      if (ch === "^" || ch === "_") {
        const isSup = ch === "^";
        i += 1;
        const grp = readBracedGroup(expr, i);
        i = grp.next;
        const tag = document.createElement(isSup ? "sup" : "sub");
        tag.className = isSup ? "m-sup" : "m-sub";
        tag.appendChild(renderFormulaFragment(grp.content));
        frag.appendChild(tag);
        continue;
      }

      if (ch === "√" && expr[i + 1] === "(") {
        const close = expr.indexOf(")", i + 2);
        if (close > i + 2) {
          const inner = expr.slice(i + 2, close);
          i = close + 1;
          const wrap = document.createElement("span");
          wrap.className = "m-sqrt";
          const rad = document.createElement("span");
          rad.className = "m-rad";
          rad.textContent = "√";
          const radBody = document.createElement("span");
          radBody.className = "m-radicand";
          radBody.appendChild(renderFormulaFragment(inner));
          wrap.appendChild(rad);
          wrap.appendChild(radBody);
          frag.appendChild(wrap);
          continue;
        }
      }

      if (/[=+\-×÷≤≥≠≈±<>]/.test(ch)) {
        const op = document.createElement("span");
        op.className = "m-op";
        op.textContent = ch === "-" ? "−" : ch;
        frag.appendChild(op);
        i += 1;
        continue;
      }

      if (/[a-zA-Z]/.test(ch)) {
        let j = i;
        while (j < len && /[a-zA-Z]/.test(expr[j])) j += 1;
        const word = expr.slice(i, j);
        i = j;
        if (word.length === 1) {
          const v = document.createElement("span");
          v.className = "m-var";
          v.textContent = word;
          frag.appendChild(v);
        } else {
          frag.appendChild(document.createTextNode(word));
        }
        continue;
      }

      if (ch === "{" || ch === "}") {
        i += 1;
        continue;
      }

      frag.appendChild(document.createTextNode(ch));
      i += 1;
    }

    return frag;
  }

  // Splits prose + $...$ / $$...$$ math segments and renders authentic math DOM nodes.
  function renderMathNodes(input) {
    const frag = document.createDocumentFragment();
    if (!input) return frag;
    const text = String(input);
    const tokenRe = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
    let last = 0;
    let match;

    while ((match = tokenRe.exec(text)) !== null) {
      if (match.index > last) {
        frag.appendChild(renderProseMath(text.slice(last, match.index)));
      }
      const isBlock = match[1] !== undefined;
      const formula = (match[1] ?? match[2] ?? "").trim();
      const box = document.createElement("span");
      box.className = isBlock ? "m-block" : "m-inline";
      box.appendChild(renderFormulaFragment(formula));
      frag.appendChild(box);
      last = tokenRe.lastIndex;
    }

    if (last < text.length) {
      frag.appendChild(renderProseMath(text.slice(last)));
    }
    return frag;
  }

  // Handles stray LaTeX or √(...) / ^ / _ that AI writes outside $...$.
  function renderProseMath(str) {
    const frag = document.createDocumentFragment();
    if (!/\\(?:frac|sqrt|times|div|pm|leq|geq|neq|approx|pi|theta|alpha|beta|Delta|sum|int|infty|rightarrow)|√\(|[A-Za-z0-9)][\^_](?:\{[^{}]+\}|[0-9ni+-])/.test(str)) {
      frag.appendChild(document.createTextNode(str));
      return frag;
    }
    // Extract math-like chunks so prose words stay upright and crisp.
    const chunkRe =
      /\\(?:frac|dfrac|tfrac)\{[^{}]+\}\{[^{}]+\}|\\sqrt\{[^{}]+\}|√\([^()]+\)|\\(?:times|cdot|div|pm|leq|le|geq|ge|neq|ne|approx|pi|theta|alpha|beta|gamma|Delta|delta|sum|int|infty|rightarrow|to|degree|circ)\b|[A-Za-z0-9)]+(?:[\^_](?:\{[^{}]+\}|[0-9ni+-]))+/g;
    let last = 0;
    let m;
    while ((m = chunkRe.exec(str)) !== null) {
      if (m.index > last) {
        frag.appendChild(document.createTextNode(str.slice(last, m.index)));
      }
      const span = document.createElement("span");
      span.className = "m-inline";
      span.appendChild(renderFormulaFragment(m[0]));
      frag.appendChild(span);
      last = chunkRe.lastIndex;
    }
    if (last < str.length) {
      frag.appendChild(document.createTextNode(str.slice(last)));
    }
    return frag;
  }

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (k === "math") node.appendChild(renderMathNodes(v));
      else if (k.startsWith("on") && typeof v === "function") {
        node.addEventListener(k.slice(2).toLowerCase(), v);
      } else if (v !== undefined && v !== null && v !== false) {
        node.setAttribute(k, v === true ? "" : String(v));
      }
    }
    for (const child of Array.isArray(children) ? children : [children]) {
      if (child === null || child === undefined || child === false) continue;
      node.appendChild(
        typeof child === "string" ? document.createTextNode(child) : child,
      );
    }
    return node;
  }

  async function api(path, { method = "GET", body } = {}) {
    const res = await fetch(path, {
      method,
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 204) return null;
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const msg =
        data?.error?.message ||
        data?.message ||
        `Permintaan gagal (${res.status})`;
      throw new Error(msg);
    }
    return data;
  }

  async function loadSession() {
    try {
      const data = await api("/api/auth/get-session");
      state.user = data?.user ?? null;
      if (state.user) {
        state.view = "home";
        await loadCurricula();
      } else {
        state.view = "auth";
      }
    } catch {
      state.user = null;
      state.view = "auth";
    }
    render();
  }

  async function loadCurricula() {
    const res = await api("/api/curricula?limit=50");
    state.curricula = res?.data ?? [];
  }

  async function openCurriculum(id) {
    state.error = "";
    state.busy = true;
    render();
    try {
      const res = await api(`/api/curricula/${encodeURIComponent(id)}`);
      state.activeCurriculum = res.data;
      state.view = "curriculum";
    } catch (err) {
      state.error = err.message;
    } finally {
      state.busy = false;
      render();
    }
  }

  async function openLesson(moduleId) {
    if (!state.activeCurriculum) return;
    state.activeModuleId = moduleId;
    state.lessonStep = 0;
    state.stepDir = "next";
    state.joyPulse = false;
    state.flippedCards = {};
    state.visitedSteps = {};
    state.hearts = 3;
    state.lessonXp = 0;
    state.quizSelected = {};
    state.quizChecked = {};
    state.error = "";
    state.view = "lesson";
    render();

    const mod = state.activeCurriculum.modules.find((m) => m.id === moduleId);
    if (mod && !mod.lesson) {
      state.busy = true;
      render();
      try {
        const res = await api(
          `/api/curricula/${encodeURIComponent(state.activeCurriculum.id)}/lesson`,
          { method: "POST", body: { moduleId } },
        );
        state.activeCurriculum = res.data;
      } catch (err) {
        state.error = err.message;
      } finally {
        state.busy = false;
        render();
      }
    }
  }

  async function toggleModule(moduleId, completed) {
    if (!state.activeCurriculum) return;
    try {
      const res = await api(
        `/api/curricula/${encodeURIComponent(state.activeCurriculum.id)}/modules`,
        { method: "PATCH", body: { moduleId, completed } },
      );
      state.activeCurriculum = res.data;
      state.curricula = state.curricula.map((c) =>
        c.id === res.data.id ? res.data : c,
      );
      render();
    } catch (err) {
      state.error = err.message;
      render();
    }
  }

  function renderAuth() {
    const isSignUp = state.authMode === "signup";
    const nameInput = el("input", {
      type: "text",
      id: "auth-name",
      placeholder: "Nama lengkap",
      required: true,
    });
    const emailInput = el("input", {
      type: "email",
      id: "auth-email",
      placeholder: "nama@email.com",
      required: true,
    });
    const passInput = el("input", {
      type: "password",
      id: "auth-pass",
      placeholder: "Minimal 8 karakter",
      required: true,
    });

    const form = el(
      "form",
      {
        class: "card",
        onSubmit: async (e) => {
          e.preventDefault();
          state.error = "";
          state.busy = true;
          render();
          try {
            if (isSignUp) {
              await api("/api/auth/sign-up/email", {
                method: "POST",
                body: {
                  name: nameInput.value.trim(),
                  email: emailInput.value.trim(),
                  password: passInput.value,
                },
              });
            } else {
              await api("/api/auth/sign-in/email", {
                method: "POST",
                body: {
                  email: emailInput.value.trim(),
                  password: passInput.value,
                },
              });
            }
            await loadSession();
          } catch (err) {
            state.error = err.message;
            state.busy = false;
            render();
          }
        },
      },
      [
        el("div", { class: "stack" }, [
          el("span", { class: "badge", text: "Nalarin · oleh Issens" }),
          el("h1", {
            text: isSignUp ? "Buat Akun Baru" : "Masuk ke Nalarin",
          }),
          el("p", {
            class: "muted",
            text: "Belajar lebih terarah dengan pencarian kurikulum akurat, materi ringkas, kuis instan, dan Tutor AI.",
          }),
        ]),
        isSignUp &&
          el("div", { class: "field" }, [
            el("label", { for: "auth-name", text: "Nama" }),
            nameInput,
          ]),
        el("div", { class: "field" }, [
          el("label", { for: "auth-email", text: "Email" }),
          emailInput,
        ]),
        el("div", { class: "field" }, [
          el("label", { for: "auth-pass", text: "Password" }),
          passInput,
        ]),
        state.error && el("div", { class: "alert", text: state.error }),
        el("button", {
          type: "submit",
          class: "btn",
          disabled: state.busy,
          text: state.busy
            ? "Memproses…"
            : isSignUp
              ? "Daftar & Mulai Belajar"
              : "Masuk",
        }),
        el("div", { class: "divider", text: "atau" }),
        el(
          "button",
          {
            type: "button",
            class: "btn btn-outline",
            disabled: state.busy,
            onClick: async () => {
              state.error = "";
              state.busy = true;
              render();
              try {
                const res = await api("/api/auth/sign-in/social", {
                  method: "POST",
                  body: { provider: "google", callbackURL: "/" },
                });
                if (res?.url) {
                  window.location.href = res.url;
                  return;
                }
                throw new Error("URL login Google tidak tersedia.");
              } catch (err) {
                state.error =
                  err.message?.includes("not found") ||
                  err.message?.includes("Provider")
                    ? "Login Google belum diaktifkan: tambahkan GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET di Environment Variables Vercel."
                    : err.message;
                state.busy = false;
                render();
              }
            },
          },
          [
            el("span", { class: "google-badge", text: "G" }),
            "Lanjutkan dengan Google",
          ],
        ),
        el(
          "button",
          {
            type: "button",
            class: "btn btn-ghost btn-sm",
            onClick: () => {
              state.authMode = isSignUp ? "signin" : "signup";
              state.error = "";
              render();
            },
          },
          isSignUp
            ? "Sudah punya akun? Masuk di sini"
            : "Belum punya akun? Daftar gratis",
        ),
      ],
    );

    const demoInner = el(
      "div",
      { class: `flip-card ${state.authDemoFlipped ? "flipped" : ""}` },
      [
        el("div", { class: "flip-face front" }, [
          el("span", { class: "badge", text: "Kartu Kilas" }),
          el("h2", { text: "Rumus luas lingkaran?" }),
          el("span", {
            class: "flip-hint",
            text: "Ketuk kartu untuk lihat jawaban ↻",
          }),
        ]),
        el("div", { class: "flip-face back center-back" }, [
          el("span", { class: "badge", text: "Jawaban" }),
          el("h1", { math: "$L = \\pi r^2$" }),
          el("span", {
            class: "flip-hint",
            text: "Ketuk lagi untuk membalik ↻",
          }),
        ]),
      ],
    );

    const demoCard = el(
      "div",
      {
        class: "flip-scene",
        onClick: () => {
          vibrate(10);
          state.authDemoFlipped = !state.authDemoFlipped;
          demoInner.classList.toggle("flipped", state.authDemoFlipped);
        },
      },
      [demoInner],
    );

    const showcase = el("div", { class: "auth-showcase" }, [
      el("div", { class: "stack", style: "gap:6px" }, [
        el("strong", { style: "font-size:20px", text: "Nalarin" }),
        el("p", {
          class: "auth-showcase-sub",
          text: "Belajar bertahap pakai Kartu Kilas 3D & kuis interaktif dari kurikulum akurat.",
        }),
      ]),
      demoCard,
      el("span", {
        class: "auth-showcase-sub",
        text: "Dikembangkan oleh Issens · Powered by Gemini AI",
      }),
    ]);

    return el("div", { class: "auth-wrap" }, [showcase, form]);
  }

  function renderHome() {
    const topicInput = el("input", {
      type: "text",
      id: "topic-input",
      placeholder: "Contoh: Matematika SMA Kelas 10, Python Dasar, UTBK SNBT",
      maxlength: 160,
      value: state.topicDraft,
      onInput: (e) => {
        state.topicDraft = e.target.value;
      },
    });

    const levels = [
      { value: "pemula", label: "Pemula" },
      { value: "menengah", label: "Menengah" },
      { value: "lanjutan", label: "Lanjutan" },
    ];

    const quickTopics = [
      "Matematika SMA Kelas 10",
      "Python Dasar",
      "UTBK SNBT",
      "Fisika Mekanika",
      "Bahasa Inggris",
    ];

    const totalDoneModules = state.curricula.reduce(
      (sum, c) => sum + c.modules.filter((m) => m.completed).length,
      0,
    );
    const firstName = (state.user?.name || "Pelajar").split(" ")[0];

    const duoStats = loadProgressStats();

    const hero = el("div", { class: "hero-header" }, [
      el("div", { class: "stack", style: "gap:4px" }, [
        el("span", {
          class: "badge",
          style: "align-self:flex-start",
          text: "Nalarin · oleh Issens",
        }),
        el("h1", { class: "hero-title", text: `Halo, ${firstName}` }),
        el("p", {
          class: "muted",
          text: "Mau menguasai topik apa hari ini?",
        }),
      ]),
      el("div", { class: "stat-pill" }, [
        el("span", {
          text: `🔥 ${duoStats.streak} hari · ⚡ ${duoStats.xp} XP · ${totalDoneModules} Modul`,
        }),
      ]),
    ]);

    const searchCard = el(
      "form",
      {
        class: "card",
        onSubmit: async (e) => {
          e.preventDefault();
          const topic = topicInput.value.trim();
          if (topic.length < 2 || state.busy) return;
          state.error = "";
          state.busy = true;
          render();
          try {
            const res = await api("/api/curricula/generate", {
              method: "POST",
              body: { topic, level: state.level },
            });
            state.topicDraft = "";
            state.curricula = [res.data, ...state.curricula];
            state.activeCurriculum = res.data;
            state.view = "curriculum";
          } catch (err) {
            state.error = err.message;
          } finally {
            state.busy = false;
            render();
          }
        },
      },
      [
        el("div", { class: "stack", style: "gap:4px" }, [
          el("h2", { text: "Cari Kurikulum Akurat" }),
          el("p", {
            class: "muted",
            text: "Ketik topik apa saja — Nalarin menyusun kurikulum runtut dengan langkah belajar, kuis selingan, dan Tutor AI.",
          }),
        ]),
        el("div", { class: "field" }, [
          el("label", { for: "topic-input", text: "Topik belajar" }),
          topicInput,
        ]),
        el(
          "div",
          { class: "chip-row" },
          quickTopics.map((qt) =>
            el("button", {
              type: "button",
              class: "chip",
              text: qt,
              onClick: () => {
                state.topicDraft = qt;
                topicInput.value = qt;
                topicInput.focus();
              },
            }),
          ),
        ),
        el("div", { class: "field" }, [
          el("label", { text: "Tingkat" }),
          makeLiquidPills("level", levels, state.level, (val) => {
            state.level = val;
            render();
          }),
        ]),
        state.error && el("div", { class: "alert", text: state.error }),
        el("button", {
          type: "submit",
          class: "btn",
          disabled: state.busy,
          text: state.busy ? "Mencari kurikulum…" : "Cari Kurikulum",
        }),
      ],
    );

    const listSection =
      state.curricula.length === 0
        ? el("div", {
            class: "card center muted",
            text: "Belum ada kurikulum tersimpan. Pilih topik di atas atau ketik topik Anda sendiri untuk mulai belajar.",
          })
        : el(
            "div",
            { class: "bento-grid" },
            state.curricula.map((item) => {
              const done = item.modules.filter((m) => m.completed).length;
              const total = item.modules.length;
              const pct = total ? Math.round((done / total) * 100) : 0;

              return el(
                "div",
                {
                  class: "list-item clickable",
                  onClick: () => void openCurriculum(item.id),
                },
                [
                  el("div", { class: "row between" }, [
                    el("span", { class: "badge", text: item.level }),
                    el("button", {
                      type: "button",
                      class: "btn btn-danger btn-sm",
                      text: "Hapus",
                      onClick: async (e) => {
                        e.stopPropagation();
                        try {
                          await api(
                            `/api/curricula/${encodeURIComponent(item.id)}`,
                            { method: "DELETE" },
                          );
                          state.curricula = state.curricula.filter(
                            (c) => c.id !== item.id,
                          );
                          render();
                        } catch (err) {
                          state.error = err.message;
                          render();
                        }
                      },
                    }),
                  ]),
                  el("h2", { text: item.topic }),
                  el("p", { class: "muted", text: item.summary }),
                  el("div", { class: "stack", style: "margin-top:auto" }, [
                    el("div", { class: "row between small muted" }, [
                      el("span", { text: `${done}/${total} modul selesai` }),
                      el("span", { text: `${pct}%` }),
                    ]),
                    el("div", { class: "progress-track" }, [
                      el("div", {
                        class: "progress-fill",
                        style: `width:${pct}%`,
                      }),
                    ]),
                  ]),
                ],
              );
            }),
          );

    return el("div", { class: "stack", style: "gap:20px" }, [
      hero,
      searchCard,
      el("div", { class: "section-head" }, [
        el("h2", { text: "Kurikulum Saya" }),
        el("span", {
          class: "small muted",
          text: `${state.curricula.length} tersimpan`,
        }),
      ]),
      listSection,
    ]);
  }

  function renderCurriculum() {
    const item = state.activeCurriculum;
    if (!item) return renderHome();
    const done = item.modules.filter((m) => m.completed).length;

    return el("div", { class: "stack" }, [
      el("button", {
        type: "button",
        class: "btn btn-ghost btn-sm",
        style: "align-self:flex-start",
        text: "← Kembali ke Beranda",
        onClick: () => {
          state.view = "home";
          state.error = "";
          render();
        },
      }),
      el("div", { class: "card" }, [
        el("div", { class: "row between wrap" }, [
          el("span", {
            class: "badge",
            text: `Tingkat ${item.level} · ${done}/${item.modules.length} selesai`,
          }),
        ]),
        el("h1", { text: item.topic }),
        el("p", { class: "muted", text: item.summary }),
      ]),
      el("h2", { text: "Jalur Belajar (pilih modul untuk mulai)" }),
      el(
        "div",
        { class: "duo-path" },
        item.modules.flatMap((mod, idx) => {
          const firstIncomplete = item.modules.findIndex((m) => !m.completed);
          const isCurrent = idx === firstIncomplete;
          const nodes = [];
          if (idx > 0) {
            nodes.push(
              el("div", {
                class: `duo-path-connector ${item.modules[idx - 1].completed ? "done" : ""}`,
              }),
            );
          }
          nodes.push(
            el(
              "div",
              {
                class: `list-item duo-path-node ${mod.completed ? "done" : ""} ${isCurrent ? "current" : ""}`,
              },
              [
                el("div", { class: "row between wrap" }, [
                  el("div", { class: "row", style: "gap:12px" }, [
                    el("span", {
                      class: `mod-num ${mod.completed ? "done" : isCurrent ? "current" : ""}`,
                      text: mod.completed
                        ? "✓"
                        : String(idx + 1).padStart(2, "0"),
                    }),
                    el("div", { class: "stack", style: "gap:2px" }, [
                      isCurrent &&
                        el("span", {
                          class: "small",
                          style: "color:var(--primary);font-weight:700",
                          text: "LANJUTKAN DI SINI",
                        }),
                      el("h3", {
                        class: mod.completed ? "strike" : "",
                        text: mod.title,
                      }),
                    ]),
                  ]),
                  el("div", { class: "row" }, [
                    el("button", {
                      type: "button",
                      class: "btn btn-outline btn-sm",
                      text: mod.completed ? "Batal" : "Selesai",
                      onClick: () => void toggleModule(mod.id, !mod.completed),
                    }),
                    el("button", {
                      type: "button",
                      class: "btn btn-sm",
                      text: isCurrent ? "Mulai →" : "Belajar →",
                      onClick: () => void openLesson(mod.id),
                    }),
                  ]),
                ]),
                el("p", { class: "muted", text: mod.summary }),
                el(
                  "ul",
                  { class: "clean" },
                  mod.objectives.map((o) => el("li", { text: o })),
                ),
              ],
            ),
          );
          return nodes;
        }),
      ),
      item.sources?.length > 0 &&
        el("div", { class: "card" }, [
          el("h3", { text: "Sumber Referensi" }),
          ...item.sources.map((s) =>
            el("a", {
              class: "source-link",
              href: s.url,
              target: "_blank",
              rel: "noopener noreferrer",
              text: s.title,
            }),
          ),
        ]),
    ]);
  }

  function buildLessonSteps(lesson) {
    const paragraphs = String(lesson.explanation || "")
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    const firstPara = paragraphs[0] || lesson.explanation;
    const restParas = paragraphs.slice(1).join("\n\n");
    const quiz = Array.isArray(lesson.quiz) ? lesson.quiz : [];
    const steps = [];

    steps.push({
      kind: "concept",
      badge: "Konsep Inti",
      title: "Pahami Dasar Materinya",
      body: firstPara,
    });

    if (lesson.keyPoints?.length) {
      steps.push({
        kind: "flashcard",
        cardKey: "points",
        badge: "Kartu Kilas · Poin Inti",
        prompt: "Apa poin-poin terpenting dari konsep yang baru kamu baca?",
        answerTitle: "Poin Penting",
        points: lesson.keyPoints,
      });
    }

    if (quiz[0]) {
      steps.push({
        kind: "quiz",
        badge: "Kuis Selingan 1",
        quizIndex: 0,
        quiz: quiz[0],
      });
    }

    steps.push({
      kind: "flashcard",
      cardKey: "example",
      badge: "Kartu Kilas · Contoh",
      prompt: restParas
        ? restParas
        : "Bayangkan contoh nyata penerapannya, lalu balik kartu untuk melihat pembahasannya.",
      answerTitle: "Contoh Penerapan",
      answerBody: lesson.example,
    });

    for (let i = 1; i < quiz.length; i += 1) {
      steps.push({
        kind: "quiz",
        badge: i === quiz.length - 1 ? "Kuis Penutup" : `Kuis Selingan ${i + 1}`,
        quizIndex: i,
        quiz: quiz[i],
      });
    }

    steps.push({
      kind: "finish",
      badge: "Selesai",
      totalQuiz: quiz.length,
    });

    return steps;
  }

  function svgEl(tag, attrs = {}, text = "") {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, String(v));
    }
    if (text) node.textContent = text;
    return node;
  }

  // Renders crisp vector SVG diagrams for math lessons directly from structured data.
  function renderMathDiagramSvg(diagram) {
    if (!diagram || !diagram.type) return null;
    const svg = svgEl("svg", {
      viewBox: "0 0 360 220",
      class: "lesson-svg",
      role: "img",
      "aria-label": diagram.caption || "Diagram matematika",
    });

    if (diagram.type === "right-triangle") {
      svg.appendChild(
        svgEl("polygon", {
          points: "70,180 280,180 70,45",
          fill: "rgba(0,122,255,0.12)",
          stroke: "#007aff",
          "stroke-width": "2.5",
          "stroke-linejoin": "round",
        }),
      );
      svg.appendChild(
        svgEl("polyline", {
          points: "70,162 88,162 88,180",
          fill: "none",
          stroke: "#007aff",
          "stroke-width": "2",
        }),
      );
      svg.appendChild(
        svgEl(
          "text",
          { x: "175", y: "202", "text-anchor": "middle", fill: "#0b1220", "font-size": "14", "font-weight": "700" },
          diagram.a,
        ),
      );
      svg.appendChild(
        svgEl(
          "text",
          { x: "56", y: "115", "text-anchor": "end", fill: "#0b1220", "font-size": "14", "font-weight": "700" },
          diagram.b,
        ),
      );
      svg.appendChild(
        svgEl(
          "text",
          { x: "194", y: "102", "text-anchor": "start", fill: "#5856d6", "font-size": "14", "font-weight": "700" },
          diagram.c,
        ),
      );
      return svg;
    }

    if (diagram.type === "circle") {
      svg.appendChild(
        svgEl("circle", {
          cx: "180",
          cy: "110",
          r: "76",
          fill: "rgba(0,122,255,0.12)",
          stroke: "#007aff",
          "stroke-width": "2.5",
        }),
      );
      svg.appendChild(
        svgEl("line", {
          x1: "180",
          y1: "110",
          x2: "256",
          y2: "110",
          stroke: "#5856d6",
          "stroke-width": "2.2",
          "stroke-dasharray": "5 4",
        }),
      );
      svg.appendChild(svgEl("circle", { cx: "180", cy: "110", r: "4", fill: "#007aff" }));
      svg.appendChild(
        svgEl(
          "text",
          { x: "218", y: "100", "text-anchor": "middle", fill: "#5856d6", "font-size": "14", "font-weight": "700" },
          `r = ${diagram.radius}`,
        ),
      );
      return svg;
    }

    if (diagram.type === "rectangle") {
      svg.appendChild(
        svgEl("rect", {
          x: "70",
          y: "50",
          width: "220",
          height: "120",
          rx: "6",
          fill: "rgba(0,122,255,0.12)",
          stroke: "#007aff",
          "stroke-width": "2.5",
        }),
      );
      svg.appendChild(
        svgEl(
          "text",
          { x: "180", y: "194", "text-anchor": "middle", fill: "#0b1220", "font-size": "14", "font-weight": "700" },
          diagram.width,
        ),
      );
      svg.appendChild(
        svgEl(
          "text",
          { x: "302", y: "115", "text-anchor": "start", fill: "#5856d6", "font-size": "14", "font-weight": "700" },
          diagram.height,
        ),
      );
      return svg;
    }

    if (diagram.type === "graph") {
      const cx = 180;
      const cy = 110;
      const scale = 18;
      for (let k = -5; k <= 5; k += 1) {
        svg.appendChild(
          svgEl("line", {
            x1: cx + k * scale,
            y1: 20,
            x2: cx + k * scale,
            y2: 200,
            stroke: "rgba(148,163,184,0.28)",
            "stroke-width": "1",
          }),
        );
        svg.appendChild(
          svgEl("line", {
            x1: 50,
            y1: cy + k * scale,
            x2: 310,
            y2: cy + k * scale,
            stroke: "rgba(148,163,184,0.28)",
            "stroke-width": "1",
          }),
        );
      }
      svg.appendChild(svgEl("line", { x1: 50, y1: cy, x2: 310, y2: cy, stroke: "#334155", "stroke-width": "1.8" }));
      svg.appendChild(svgEl("line", { x1: cx, y1: 20, x2: cx, y2: 200, stroke: "#334155", "stroke-width": "1.8" }));
      svg.appendChild(svgEl("text", { x: "314", y: cy + 4, fill: "#334155", "font-size": "12", "font-weight": "700" }, "x"));
      svg.appendChild(svgEl("text", { x: cx + 6, y: "24", fill: "#334155", "font-size": "12", "font-weight": "700" }, "y"));

      const a = Number(diagram.a) || 0;
      const b = Number(diagram.b) || 0;
      const c = Number(diagram.c) || 0;
      const fn = diagram.fn || "poly";
      const pts = [];
      for (let x = -6; x <= 6; x += 0.15) {
        const y =
          fn === "sin"
            ? a * Math.sin((b || 1) * x) + c
            : fn === "cos"
              ? a * Math.cos((b || 1) * x) + c
              : a * x * x + b * x + c;
        const px = cx + x * scale;
        const py = cy - y * scale;
        if (py >= 18 && py <= 202) pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
      }
      if (pts.length > 1) {
        svg.appendChild(
          svgEl("polyline", {
            points: pts.join(" "),
            fill: "none",
            stroke: "#007aff",
            "stroke-width": "2.8",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
          }),
        );
      }
      if (diagram.label) {
        svg.appendChild(
          svgEl(
            "text",
            { x: "180", y: "214", "text-anchor": "middle", fill: "#5856d6", "font-size": "13", "font-weight": "700" },
            diagram.label,
          ),
        );
      }
      return svg;
    }

    if (diagram.type === "fraction") {
      const den = Math.max(1, Math.min(16, Number(diagram.denominator) || 4));
      const num = Math.max(0, Math.min(den, Number(diagram.numerator) || 1));
      const totalW = 280;
      const startX = 40;
      const cellW = totalW / den;
      for (let idx = 0; idx < den; idx += 1) {
        svg.appendChild(
          svgEl("rect", {
            x: startX + idx * cellW,
            y: 72,
            width: cellW - 2,
            height: 64,
            rx: "6",
            fill: idx < num ? "rgba(0,122,255,0.72)" : "rgba(148,163,184,0.18)",
            stroke: "#007aff",
            "stroke-width": "1.6",
          }),
        );
      }
      svg.appendChild(
        svgEl(
          "text",
          { x: "180", y: "168", "text-anchor": "middle", fill: "#0b1220", "font-size": "16", "font-weight": "700" },
          `${num} / ${den}`,
        ),
      );
      return svg;
    }

    return null;
  }

  function renderLesson() {
    const item = state.activeCurriculum;
    const mod = item?.modules.find((m) => m.id === state.activeModuleId);
    if (!item || !mod) return renderHome();

    let tabBody = null;
    if (!mod.lesson) {
      tabBody = el("div", { class: "card" }, [
        state.busy
          ? el("div", { class: "stack" }, [
              el("p", {
                class: "muted",
                text: "Menyiapkan langkah belajar & kuis selingan…",
              }),
              el("div", { class: "skeleton" }),
              el("div", { class: "skeleton skeleton-lg" }),
              el("div", { class: "skeleton" }),
            ])
          : state.error
            ? el("div", { class: "stack" }, [
                el("div", { class: "alert", text: state.error }),
                el("button", {
                  type: "button",
                  class: "btn btn-outline",
                  text: "Coba Lagi",
                  onClick: () => void openLesson(mod.id),
                }),
              ])
            : el("p", { class: "muted", text: "Memuat materi…" }),
      ]);
    } else {
      const steps = buildLessonSteps(mod.lesson);
      const stepIdx = Math.min(state.lessonStep, steps.length - 1);
      const current = steps[stepIdx];
      const isQuiz = current.kind === "quiz";
      const selected = isQuiz
        ? state.quizSelected[current.quizIndex]
        : undefined;
      const checked = isQuiz
        ? Boolean(state.quizChecked[current.quizIndex])
        : false;
      const progressPct = Math.round(((stepIdx + 1) / steps.length) * 100);
      const heartsText =
        "❤️".repeat(Math.max(0, state.hearts)) +
        "🤍".repeat(Math.max(0, 3 - state.hearts));

      const duoHud = el("div", { class: "duo-hud" }, [
        el("button", {
          type: "button",
          class: "btn btn-ghost btn-sm",
          text: "✕",
          "aria-label": "Kembali ke jalur belajar",
          onClick: () => {
            state.view = "curriculum";
            state.error = "";
            render();
          },
        }),
        el("div", { class: "duo-bar-track" }, [
          el("div", {
            class: "duo-bar-fill",
            style: `width:${progressPct}%`,
          }),
        ]),
        el("span", { class: "duo-xp", text: `⚡ +${state.lessonXp} XP` }),
        el("span", { class: "duo-hearts", text: heartsText }),
      ]);

      let cardContent = [];
      let cardCls = `card step-card ${state.joyPulse ? "joy-hit" : state.stepDir === "prev" ? "dir-prev" : "dir-next"}`;

      if (current.kind === "concept") {
        const diagramSvg = renderMathDiagramSvg(mod.lesson.diagram);
        const img = mod.lesson.image;
        const googleImgUrl = `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(`${item.topic} ${mod.title}`)}`;
        const figureEl = diagramSvg
          ? el("figure", { class: "lesson-figure" }, [
              diagramSvg,
              el("figcaption", { class: "lesson-figcaption" }, [
                el("span", {
                  text: `Diagram: ${mod.lesson.diagram.caption || mod.title}`,
                }),
                el("span", { class: "badge", text: "SVG Presisi" }),
              ]),
            ])
          : img?.url
            ? el("figure", { class: "lesson-figure" }, [
                el("img", {
                  src: img.url,
                  alt: img.caption || mod.title,
                  loading: "lazy",
                  onError: (e) => {
                    const fig = e.target?.closest("figure");
                    if (fig) fig.remove();
                  },
                }),
                el("figcaption", { class: "lesson-figcaption" }, [
                  el("span", { text: `Ilustrasi: ${img.caption || mod.title}` }),
                  el("a", {
                    class: "source-link",
                    href: googleImgUrl,
                    target: "_blank",
                    rel: "noopener noreferrer",
                    text: "Lihat gambar lain di Google ↗",
                  }),
                ]),
              ])
            : null;

        cardContent = [
          el("span", {
            class: "badge",
            style: "align-self:flex-start",
            text: current.badge,
          }),
          el("h2", { text: current.title }),
          figureEl,
          el("p", {
            class: "math-text",
            math: current.body,
          }),
        ];
      } else if (current.kind === "flashcard") {
        const isFlipped = Boolean(state.flippedCards[current.cardKey]);
        const flipInner = el(
          "div",
          { class: `flip-card lesson-flip ${isFlipped ? "flipped" : ""}` },
          [
            el("div", { class: "flip-face front" }, [
              el("span", { class: "badge", text: "Pertanyaan / Ingat Kembali" }),
              el("h2", {
                class: "math-text",
                math: current.prompt,
              }),
              el("span", {
                class: "flip-hint",
                text: "Ketuk kartu untuk membalik ↻",
              }),
            ]),
            el("div", { class: "flip-face back" }, [
              el("span", { class: "badge", text: current.answerTitle }),
              current.points
                ? el(
                    "ul",
                    { class: "clean" },
                    current.points.map((pt) => el("li", { math: pt })),
                  )
                : el("p", {
                    class: "math-text",
                    math: current.answerBody,
                  }),
              el("span", {
                class: "flip-hint",
                text: "Ketuk lagi untuk melihat sisi depan ↻",
              }),
            ]),
          ],
        );

        cardContent = [
          el("span", {
            class: "badge",
            style: "align-self:flex-start",
            text: current.badge,
          }),
          el(
            "div",
            {
              class: "flip-scene",
              onClick: () => {
                vibrate(12);
                const next = !state.flippedCards[current.cardKey];
                state.flippedCards[current.cardKey] = next;
                flipInner.classList.toggle("flipped", next);
              },
            },
            [flipInner],
          ),
        ];
      } else if (current.kind === "quiz") {
        cardCls += " quiz-step";
        const q = current.quiz;
        const letters = ["A", "B", "C", "D", "E"];
        const isCorrect = checked && selected === q.answerIndex;

        cardContent = [
          el("span", {
            class: "badge",
            style: "align-self:flex-start",
            text: current.badge,
          }),
          el("h2", {
            class: "math-text",
            math: q.question,
          }),
          el(
            "div",
            { class: "stack" },
            q.options.map((opt, optIdx) => {
              let cls = "quiz-opt duo-opt";
              if (checked && optIdx === q.answerIndex) cls += " correct";
              else if (checked && optIdx === selected) cls += " wrong";
              else if (!checked && optIdx === selected) cls += " selected";
              return el(
                "button",
                {
                  type: "button",
                  class: cls,
                  disabled: checked,
                  onClick: () => {
                    if (checked) return;
                    vibrate(10);
                    state.joyPulse = false;
                    state.quizSelected[current.quizIndex] = optIdx;
                    render();
                  },
                },
                [
                  el("span", {
                    class: "duo-opt-key",
                    text: letters[optIdx] || String(optIdx + 1),
                  }),
                  el("span", { math: opt }),
                ],
              );
            }),
          ),
          checked &&
            el("div", { class: `duo-feedback ${isCorrect ? "ok" : "bad"}` }, [
              el("strong", {
                text: isCorrect
                  ? "Hebat! Jawaban Benar (+25 XP)"
                  : "Belum tepat — yuk pahami pembahasannya",
              }),
              el("span", {
                class: "math-text small",
                math: q.explanation,
              }),
            ]),
        ];
      } else if (current.kind === "finish") {
        cardCls += " finish-step";
        const correctCount = mod.lesson.quiz.filter(
          (q, idx) => state.quizSelected[idx] === q.answerIndex,
        ).length;
        const accuracy =
          current.totalQuiz > 0
            ? Math.round((correctCount / current.totalQuiz) * 100)
            : 100;
        const totalEarned = Math.max(20, state.lessonXp + 20);

        cardContent = [
          el("div", { class: "duo-trophy", text: "🏆" }),
          el("h2", {
            class: "center",
            text: "Luar Biasa! Modul Tuntas!",
          }),
          el("div", { class: "duo-summary-grid" }, [
            el("div", { class: "duo-stat-box" }, [
              el("span", { class: "small muted", text: "Total XP" }),
              el("span", { class: "duo-stat-val", text: `+${totalEarned}` }),
            ]),
            el("div", { class: "duo-stat-box" }, [
              el("span", { class: "small muted", text: "Akurasi" }),
              el("span", { class: "duo-stat-val", text: `${accuracy}%` }),
            ]),
            el("div", { class: "duo-stat-box" }, [
              el("span", { class: "small muted", text: "Nyawa" }),
              el("span", { class: "duo-stat-val", text: `${state.hearts}/3` }),
            ]),
          ]),
          el("div", { class: "row wrap", style: "justify-content:center" }, [
            el("button", {
              type: "button",
              class: "btn",
              text: mod.completed
                ? "Klaim XP & Kembali"
                : "Klaim XP & Selesaikan Modul",
              onClick: async () => {
                vibrate([15, 25, 35]);
                addXp(totalEarned);
                if (!mod.completed) {
                  await toggleModule(mod.id, true);
                }
                state.view = "curriculum";
                render();
              },
            }),
            el("button", {
              type: "button",
              class: "btn btn-outline",
              text: "Ulangi Latihan",
              onClick: () => {
                state.lessonStep = 0;
                state.stepDir = "prev";
                state.joyPulse = false;
                state.flippedCards = {};
                state.visitedSteps = {};
                state.hearts = 3;
                state.lessonXp = 0;
                state.quizSelected = {};
                state.quizChecked = {};
                render();
              },
            }),
          ]),
        ];
      }

      const navRow =
        current.kind === "finish"
          ? null
          : el("div", { class: "row between" }, [
              el("button", {
                type: "button",
                class: "btn btn-outline",
                disabled: stepIdx === 0,
                text: "← Sebelumnya",
                onClick: () => {
                  if (stepIdx > 0) {
                    vibrate(8);
                    state.stepDir = "prev";
                    state.joyPulse = false;
                    state.lessonStep = stepIdx - 1;
                    render();
                  }
                },
              }),
              isQuiz && !checked
                ? el("button", {
                    type: "button",
                    class: "btn",
                    disabled: selected === undefined,
                    text:
                      selected === undefined
                        ? "Pilih Jawaban"
                        : "Periksa Jawaban",
                    onClick: () => {
                      if (selected === undefined) return;
                      state.quizChecked[current.quizIndex] = true;
                      if (selected === current.quiz.answerIndex) {
                        state.lessonXp += 25;
                        state.joyPulse = true;
                        launchJoyEffect("+25 XP ✨");
                      } else {
                        state.hearts = Math.max(0, state.hearts - 1);
                        state.joyPulse = false;
                        vibrate([45, 30, 45]);
                        playTone("bad");
                      }
                      render();
                    },
                  })
                : el("button", {
                    type: "button",
                    class: "btn",
                    text:
                      stepIdx === steps.length - 2
                        ? "Lihat Hasil →"
                        : "Lanjut →",
                    onClick: () => {
                      vibrate(10);
                      if (!isQuiz && !state.visitedSteps[stepIdx]) {
                        state.visitedSteps[stepIdx] = true;
                        state.lessonXp += 10;
                      }
                      state.stepDir = "next";
                      state.joyPulse = false;
                      if (stepIdx < steps.length - 1) {
                        state.lessonStep = stepIdx + 1;
                        if (steps[state.lessonStep]?.kind === "finish") {
                          launchJoyEffect("finish");
                        }
                        render();
                      }
                    },
                  }),
            ]);

      tabBody = el("div", { class: "stack" }, [
        duoHud,
        el("div", { class: cardCls }, cardContent),
        navRow,
      ]);
    }

    return el("div", { class: "stack" }, [
      el("div", { class: "stack", style: "gap:4px" }, [
        el("span", {
          class: "badge",
          style: "align-self:flex-start",
          text: `${item.topic} · ${item.level}`,
        }),
        el("h1", { text: mod.title }),
      ]),
      tabBody,
    ]);
  }

  function renderDev() {
    return el("div", { class: "stack" }, [
      el("button", {
        type: "button",
        class: "btn btn-ghost btn-sm",
        style: "align-self:flex-start",
        text: "← Kembali",
        onClick: () => {
          state.view = state.user ? "home" : "auth";
          render();
        },
      }),
      el("div", { class: "card" }, [
        el("span", {
          class: "badge",
          style: "align-self:flex-start",
          text: "Developer Menu",
        }),
        el("h1", { text: "Issens" }),
        el("p", {
          class: "muted",
          text: "Pengembang aplikasi Nalarin — belajar cerdas dengan kurikulum akurat, materi ringkas, kuis instan, dan Tutor AI.",
        }),
      ]),
      el("div", { class: "card" }, [
        el("h2", { text: "Info Aplikasi" }),
        el("div", { class: "info-row" }, [
          el("span", { class: "muted", text: "Nama Aplikasi" }),
          el("strong", { text: "Nalarin" }),
        ]),
        el("div", { class: "info-row" }, [
          el("span", { class: "muted", text: "Developer" }),
          el("strong", { text: "Issens" }),
        ]),
        el("div", { class: "info-row" }, [
          el("span", { class: "muted", text: "Origin Server" }),
          el("strong", { text: window.location.origin }),
        ]),
        state.user &&
          el("div", { class: "info-row" }, [
            el("span", { class: "muted", text: "Akun Aktif" }),
            el("strong", { text: state.user.email }),
          ]),
      ]),
      el("div", { class: "card" }, [
        el("h2", { text: "Konfigurasi AI & Google OAuth" }),
        el("p", {
          class: "muted",
          text: "Atur GEMINI_API_KEY, GOOGLE_CLIENT_ID, dan GOOGLE_CLIENT_SECRET di .env.local (lokal) atau Environment Variables Vercel.",
        }),
        el("div", { class: "info-row" }, [
          el("span", { class: "muted", text: "Google Redirect URI" }),
          el("strong", {
            class: "small",
            text: `${window.location.origin}/api/auth/callback/google`,
          }),
        ]),
        state.devHealth &&
          el("div", {
            class: `alert ${state.devHealth.ok ? "alert-ok" : ""}`,
            text: state.devHealth.text,
          }),
        el("button", {
          type: "button",
          class: "btn btn-outline",
          text: "Cek Koneksi API & Database",
          onClick: async () => {
            state.devHealth = { ok: true, text: "Mengecek…" };
            render();
            try {
              const res = await api("/api/health/ready");
              state.devHealth = {
                ok: true,
                text: `Server OK · Database: ${res.database}`,
              };
            } catch (err) {
              state.devHealth = { ok: false, text: err.message };
            }
            render();
          },
        }),
      ]),
    ]);
  }

  function render() {
    logoutBtn.classList.toggle("hidden", !state.user);
    appEl.replaceChildren();
    if (state.view === "auth") appEl.appendChild(renderAuth());
    else if (state.view === "home") appEl.appendChild(renderHome());
    else if (state.view === "curriculum") appEl.appendChild(renderCurriculum());
    else if (state.view === "lesson") appEl.appendChild(renderLesson());
    else if (state.view === "dev") appEl.appendChild(renderDev());
    else {
      appEl.appendChild(
        el("div", { class: "card center muted", text: "Memuat Nalarin…" }),
      );
    }
  }

  brandBtn.addEventListener("click", () => {
    state.view = state.user ? "home" : "auth";
    state.error = "";
    render();
  });

  devBtn.addEventListener("click", () => {
    state.view = "dev";
    state.error = "";
    render();
  });

  logoutBtn.addEventListener("click", async () => {
    try {
      await api("/api/auth/sign-out", { method: "POST", body: {} });
    } catch {
      // Ignore sign-out errors and clear local state.
    }
    state.user = null;
    state.curricula = [];
    state.activeCurriculum = null;
    state.view = "auth";
    render();
  });

  void loadSession();
})();
