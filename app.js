/* ==========================================
   FOCUS FLOW WEB - CORE APPLICATION LOGIC
   ========================================== */

// --- CONFIGURATION & SEED DATA ---
const CATEGORIES = {
  "1": { name: "Deep Work", color: "var(--color-deepwork)", hex: "#6200EE" },
  "2": { name: "Meetings", color: "var(--color-meetings)", hex: "#03DAC6" },
  "3": { name: "Admin/Email", color: "var(--color-admin)", hex: "#CF6679" },
  "4": { name: "Learning", color: "var(--color-learning)", hex: "#BB86FC" }
};

const DEFAULT_TASKS = [
  { id: "1", name: "Project Alpha Development", categoryId: "1", completed: false },
  { id: "2", name: "Team Sync", categoryId: "2", completed: false },
  { id: "3", name: "Inbox Zero", categoryId: "3", completed: false },
  { id: "4", name: "Kotlin Coroutines Study", categoryId: "4", completed: false }
];

// Seed dummy productivity history (last 7 days) if starting empty
const SEED_HISTORY = () => {
  const now = new Date();
  const entries = [];
  
  // Seed random time entries over the past 6 days to populate the graphs
  for (let i = 6; i > 0; i--) {
    const dayDate = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    // Deep work (Category 1, Task 1)
    dayDate.setHours(9, 0, 0, 0);
    const duration1 = Math.floor(Math.random() * 2 * 3600) + 1800; // 0.5 - 2.5 hours
    entries.push({
      id: `seed-dw-${i}`,
      taskId: "1",
      startTime: dayDate.toISOString(),
      endTime: new Date(dayDate.getTime() + duration1 * 1000).toISOString()
    });

    // Learning (Category 4, Task 4)
    dayDate.setHours(14, 0, 0, 0);
    const duration2 = Math.floor(Math.random() * 1 * 3600) + 1200; // 20 min - 1.3 hours
    entries.push({
      id: `seed-l-${i}`,
      taskId: "4",
      startTime: dayDate.toISOString(),
      endTime: new Date(dayDate.getTime() + duration2 * 1000).toISOString()
    });

    // Admin/Email (Category 3, Task 3)
    dayDate.setHours(16, 0, 0, 0);
    const duration3 = Math.floor(Math.random() * 30 * 60) + 600; // 10 min - 40 min
    entries.push({
      id: `seed-adm-${i}`,
      taskId: "3",
      startTime: dayDate.toISOString(),
      endTime: new Date(dayDate.getTime() + duration3 * 1000).toISOString()
    });
  }
  return entries;
};

// --- APP STATE ENGINE ---
class FocusFlowApp {
  constructor() {
    this.loadState();
    this.timerInterval = null;
    this.activeTimeEntry = null;
    this.timerMode = "pomodoro"; // pomodoro, short-break, long-break, stopwatch
    this.timerState = "paused"; // running, paused
    
    // Timer values (in seconds)
    this.pomodoroDuration = 25 * 60;
    this.shortBreakDuration = 5 * 60;
    this.longBreakDuration = 15 * 60;
    this.timerRemaining = this.pomodoroDuration;
    
    // Audio Context for Ambient Synthesizer
    this.audioCtx = null;
    this.activeSynthesizer = null;
    this.ambientSoundName = "none";
    this.ambientVolume = 0.5;

    // DOM Binding
    this.bindDOM();
    this.registerEvents();
    
    // Initial Render
    this.render();
    this.updateCharts();
    this.updateDashboardStats();
  }

  loadState() {
    this.tasks = JSON.parse(localStorage.getItem("ff_tasks")) || DEFAULT_TASKS;
    this.timeEntries = JSON.parse(localStorage.getItem("ff_time_entries"));
    
    if (!this.timeEntries) {
      this.timeEntries = SEED_HISTORY();
      localStorage.setItem("ff_time_entries", JSON.stringify(this.timeEntries));
    }
    
    this.streak = parseInt(localStorage.getItem("ff_streak")) || 3; // Seed streak at 3 days
    this.lastFocusDay = localStorage.getItem("ff_last_focus_day") || "";
  }

  saveState() {
    localStorage.setItem("ff_tasks", JSON.stringify(this.tasks));
    localStorage.setItem("ff_time_entries", JSON.stringify(this.timeEntries));
    localStorage.setItem("ff_streak", this.streak.toString());
    localStorage.setItem("ff_last_focus_day", this.lastFocusDay);
  }

  bindDOM() {
    // Timer Display & Visuals
    this.domProgressRing = document.getElementById("timer-progress");
    this.domTimerDisplay = document.getElementById("timer-display");
    this.domActiveTask = document.getElementById("active-task-display");
    this.domTimerSection = document.querySelector(".timer-section");

    // Controls
    this.domPlayPauseBtn = document.getElementById("btn-play-pause");
    this.domIconPlay = this.domPlayPauseBtn.querySelector(".icon-play");
    this.domIconPause = this.domPlayPauseBtn.querySelector(".icon-pause");
    this.domResetBtn = document.getElementById("btn-reset");

    // Mode selectors
    this.domModeBtns = {
      "pomodoro": document.getElementById("mode-pomodoro"),
      "short-break": document.getElementById("mode-short-break"),
      "long-break": document.getElementById("mode-long-break"),
      "stopwatch": document.getElementById("mode-stopwatch"),
    };

    // Task Board
    this.domTaskFilter = document.getElementById("task-filter");
    this.domAddTaskForm = document.getElementById("add-task-form");
    this.domTaskInput = document.getElementById("task-input");
    this.domCategorySelect = document.getElementById("category-select");
    this.domTaskList = document.getElementById("task-list");

    // Soundscape
    this.domSoundCards = document.querySelectorAll(".sound-card");
    this.domVolumeSlider = document.getElementById("sound-volume");

    // Stats / Dashboard
    this.domStatStreak = document.getElementById("stat-streak");
    this.domStatTodayTime = document.getElementById("stat-today-time");
    this.domClearStatsBtn = document.getElementById("btn-clear-stats");
    this.domWisdomInsight = document.getElementById("wisdom-insight");
  }

  registerEvents() {
    // Timer controls
    this.domPlayPauseBtn.addEventListener("click", () => this.toggleTimer());
    this.domResetBtn.addEventListener("click", () => this.resetTimer());

    // Timer Mode switching
    Object.keys(this.domModeBtns).forEach(mode => {
      this.domModeBtns[mode].addEventListener("click", () => this.switchMode(mode));
    });

    // Task filtration
    this.domTaskFilter.addEventListener("change", () => this.renderTasks());

    // Task insertion
    this.domAddTaskForm.addEventListener("submit", (e) => {
      e.preventDefault();
      this.addTask();
    });

    // Sound toggling
    this.domSoundCards.forEach(card => {
      card.addEventListener("click", () => {
        const soundName = card.getAttribute("data-sound");
        this.selectAmbientSound(soundName);
      });
    });

    // Volume adjusting
    this.domVolumeSlider.addEventListener("input", (e) => {
      this.ambientVolume = parseFloat(e.target.value);
      if (this.activeSynthesizer) {
        this.activeSynthesizer.setVolume(this.ambientVolume);
      }
    });

    // Clear stats button
    this.domClearStatsBtn.addEventListener("click", () => {
      if (confirm("Are you sure you want to clear all logged time tracking data? This resets your analytics.")) {
        this.timeEntries = [];
        this.activeTimeEntry = null;
        this.streak = 0;
        this.lastFocusDay = "";
        this.saveState();
        this.updateCharts();
        this.updateDashboardStats();
        if (this.timerState === "running" && this.timerMode === "stopwatch") {
          this.resetTimer();
        }
      }
    });
  }

  // --- TIMER STATE MACHINE ---
  switchMode(newMode) {
    if (this.timerMode === newMode) return;
    
    // Stop current tracking if running
    const wasRunning = this.timerState === "running";
    if (wasRunning) {
      this.pauseTimer();
    }

    // Set new modes and durations
    this.timerMode = newMode;
    Object.keys(this.domModeBtns).forEach(m => {
      this.domModeBtns[m].classList.toggle("active", m === newMode);
    });

    this.resetTimerDurations();
    this.renderTimerDisplay();
    this.updateProgressRing(100);

    if (wasRunning && newMode !== "stopwatch") {
      this.startTimer();
    }
  }

  resetTimerDurations() {
    if (this.timerMode === "pomodoro") {
      this.timerRemaining = this.pomodoroDuration;
    } else if (this.timerMode === "short-break") {
      this.timerRemaining = this.shortBreakDuration;
    } else if (this.timerMode === "long-break") {
      this.timerRemaining = this.longBreakDuration;
    } else if (this.timerMode === "stopwatch") {
      this.timerRemaining = 0; // Counts UP
    }
  }

  toggleTimer() {
    if (this.timerState === "running") {
      this.pauseTimer();
    } else {
      this.startTimer();
    }
  }

  startTimer() {
    this.timerState = "running";
    this.domIconPlay.style.display = "none";
    this.domIconPause.style.display = "block";
    this.domTimerSection.classList.add("timer-running");

    // Initialize Web Audio API on user interaction if not done yet
    this.initAudioContext();
    this.startAmbientSoundSynth();

    // Start a Time Entry if a task is chosen and we aren't in break mode
    if (this.timerMode !== "short-break" && this.timerMode !== "long-break") {
      const activeTask = this.tasks.find(t => t.id === this.activeTaskId);
      if (activeTask) {
        this.startTrackingTask(activeTask.id);
      }
    }

    const startTime = Date.now();
    const startRemaining = this.timerRemaining;

    this.timerInterval = setInterval(() => {
      if (this.timerMode === "stopwatch") {
        // Counting UP
        this.timerRemaining++;
        this.renderTimerDisplay();
        
        // Progress ring can spin/pulse in stopwatch mode
        const dashOffset = (this.timerRemaining % 60) / 60 * 100;
        this.updateProgressRing(dashOffset);
        
        // Save current tracking status
        if (this.activeTimeEntry) {
          this.updateDashboardStats();
        }
      } else {
        // Counting DOWN (Pomodoro / Breaks)
        this.timerRemaining--;
        this.renderTimerDisplay();
        
        const totalDuration = this.getTotalModeDuration();
        const percentLeft = (this.timerRemaining / totalDuration) * 100;
        this.updateProgressRing(percentLeft);

        if (this.timerRemaining <= 0) {
          this.handleTimerCompletion();
        }
      }
    }, 1000);
  }

  pauseTimer() {
    this.timerState = "paused";
    this.domIconPlay.style.display = "block";
    this.domIconPause.style.display = "none";
    this.domTimerSection.classList.remove("timer-running");
    
    clearInterval(this.timerInterval);
    this.stopAmbientSoundSynth();
    
    // Finalize current time entry tracking
    if (this.activeTimeEntry) {
      this.stopTrackingTask();
    }
  }

  resetTimer() {
    const wasRunning = this.timerState === "running";
    this.pauseTimer();
    this.resetTimerDurations();
    this.renderTimerDisplay();
    this.updateProgressRing(100);
    
    if (wasRunning) {
      // Clean display state
      this.updateProgressRing(100);
    }
  }

  getTotalModeDuration() {
    if (this.timerMode === "pomodoro") return this.pomodoroDuration;
    if (this.timerMode === "short-break") return this.shortBreakDuration;
    if (this.timerMode === "long-break") return this.longBreakDuration;
    return 1;
  }

  renderTimerDisplay() {
    const hours = Math.floor(this.timerRemaining / 3600);
    const minutes = Math.floor((this.timerRemaining % 3600) / 60);
    const seconds = this.timerRemaining % 60;

    let timeString = "";
    if (this.timerMode === "stopwatch" && hours > 0) {
      timeString = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    } else {
      timeString = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
    
    this.domTimerDisplay.textContent = timeString;
    document.title = `(${timeString}) Focus Flow`;
  }

  updateProgressRing(percentage) {
    // 2 * PI * r (r=95) = 596.90
    const circumference = 596.9;
    const offset = circumference - (percentage / 100) * circumference;
    this.domProgressRing.style.strokeDashoffset = offset;
  }

  handleTimerCompletion() {
    this.pauseTimer();
    this.playCompletionSound();
    
    // If it was a Pomodoro, log the completed time entry
    if (this.timerMode === "pomodoro" && this.activeTaskId) {
      // Ensure the entry is written to history
      const now = new Date();
      const startTime = new Date(now.getTime() - this.pomodoroDuration * 1000);
      
      const newLog = {
        id: `entry-${Date.now()}`,
        taskId: this.activeTaskId,
        startTime: startTime.toISOString(),
        endTime: now.toISOString()
      };
      
      this.timeEntries.push(newLog);
      this.saveState();
      this.updateCharts();
      this.updateDashboardStats();
      alert("Flow session completed! Time to take a short breather.");
      this.switchMode("short-break");
    } else {
      alert("Break complete! Ready to start your next flow session?");
      this.switchMode("pomodoro");
    }
  }

  // --- TIME TRACKING DATABASE OPERATORS ---
  startTrackingTask(taskId) {
    if (this.activeTimeEntry) return;

    this.activeTimeEntry = {
      id: `entry-${Date.now()}`,
      taskId: taskId,
      startTime: new Date().toISOString(),
      endTime: null
    };
    
    this.activeTaskId = taskId;
    
    // Reflect in UI
    this.renderTasks();
    const task = this.tasks.find(t => t.id === taskId);
    if (task) {
      this.domActiveTask.textContent = `Flowing: ${task.name}`;
      this.domActiveTask.classList.add("accent-text");
    }
  }

  stopTrackingTask() {
    if (!this.activeTimeEntry) return;

    this.activeTimeEntry.endTime = new Date().toISOString();
    
    // Prevent logging zero duration sessions (e.g. accidental clicks)
    const duration = (new Date(this.activeTimeEntry.endTime) - new Date(this.activeTimeEntry.startTime)) / 1000;
    if (duration >= 3) { // minimum 3 seconds tracked
      this.timeEntries.push(this.activeTimeEntry);
      this.updateDayStreak();
      this.saveState();
      this.updateCharts();
      this.updateDashboardStats();
    }

    this.activeTimeEntry = null;
    
    // Update task list item state
    this.renderTasks();
    this.domActiveTask.textContent = "No task active";
    this.domActiveTask.classList.remove("accent-text");
  }

  selectActiveTaskForTimer(taskId) {
    const task = this.tasks.find(t => t.id === taskId);
    if (!task) return;

    if (this.activeTaskId === taskId) {
      // Toggle off
      if (this.timerState === "running") {
        this.pauseTimer();
      } else {
        this.activeTaskId = null;
        this.domActiveTask.textContent = "No task active";
        this.domActiveTask.classList.remove("accent-text");
        this.renderTasks();
      }
    } else {
      // Change active task
      const wasRunning = this.timerState === "running";
      if (wasRunning) {
        this.pauseTimer();
      }
      
      this.activeTaskId = taskId;
      this.domActiveTask.textContent = `Ready: ${task.name}`;
      this.domActiveTask.classList.add("accent-text");
      this.renderTasks();
      
      if (wasRunning) {
        this.startTimer();
      }
    }
  }

  updateDayStreak() {
    const todayStr = new Date().toDateString();
    if (this.lastFocusDay === todayStr) return; // already counted today

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toDateString();

    if (this.lastFocusDay === yesterdayStr) {
      this.streak += 1;
    } else if (this.lastFocusDay === "") {
      this.streak = 1;
    } else {
      // Streak broken, reset to 1
      this.streak = 1;
    }
    
    this.lastFocusDay = todayStr;
  }

  // --- TASK MANAGEMENT ENGINE ---
  renderTasks() {
    this.domTaskList.innerHTML = "";
    
    const filter = this.domTaskFilter.value;
    const filteredTasks = this.tasks.filter(task => {
      if (filter === "all") return true;
      return task.categoryId === filter;
    });

    if (filteredTasks.length === 0) {
      this.domTaskList.innerHTML = `
        <li style="text-align: center; color: var(--color-text-dim); padding: 1.5rem; font-size: 0.85rem;">
          No tasks found here. Build a fresh challenge above!
        </li>
      `;
      return;
    }

    filteredTasks.forEach(task => {
      const category = CATEGORIES[task.categoryId] || { name: "Other", color: "gray" };
      const isActive = this.activeTaskId === task.id;
      const isCurrentlyRunning = isActive && this.timerState === "running";
      
      const li = document.createElement("li");
      li.className = `task-item ${task.completed ? 'completed' : ''} ${isActive ? 'active-tracking' : ''}`;
      
      li.innerHTML = `
        <div class="task-item-left">
          <div class="category-dot cat-${task.categoryId}"></div>
          <div class="task-details">
            <span class="task-name" title="${task.name}">${task.name}</span>
            <span class="task-meta">
              <span>${category.name}</span>
              •
              <span>Total tracked: ${this.getTaskTrackedTimeFormatted(task.id)}</span>
            </span>
          </div>
        </div>
        <div class="task-item-actions">
          <button class="task-btn task-btn-complete" title="${task.completed ? 'Reopen task' : 'Complete task'}">
            ${task.completed ? `
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <path d="M20 6L9 17l-5-5"></path>
              </svg>
            ` : `
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10"></circle>
              </svg>
            `}
          </button>
          
          <button class="task-btn task-btn-track" title="${isCurrentlyRunning ? 'Pause tracking' : 'Start tracking'}">
            ${isCurrentlyRunning ? `
              <svg viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="4" width="4" height="16" rx="1"></rect>
                <rect x="14" y="4" width="4" height="16" rx="1"></rect>
              </svg>
            ` : `
              <svg viewBox="0 0 24 24" fill="currentColor">
                <polygon points="5 3 19 12 5 21 5 3"></polygon>
              </svg>
            `}
          </button>
          
          <button class="task-btn task-btn-delete" title="Delete task permanently">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
            </svg>
          </button>
        </div>
      `;

      // Complete Click Event
      li.querySelector(".task-btn-complete").addEventListener("click", () => {
        task.completed = !task.completed;
        if (task.completed && isActive) {
          this.pauseTimer();
          this.activeTaskId = null;
          this.domActiveTask.textContent = "No task active";
        }
        this.saveState();
        this.renderTasks();
      });

      // Track Click Event
      li.querySelector(".task-btn-track").addEventListener("click", () => {
        if (task.completed) return;
        this.selectActiveTaskForTimer(task.id);
      });

      // Delete Click Event
      li.querySelector(".task-btn-delete").addEventListener("click", () => {
        if (confirm(`Remove "${task.name}"? Historical tracked logs will remain in analytics.`)) {
          if (isActive) {
            this.pauseTimer();
            this.activeTaskId = null;
            this.domActiveTask.textContent = "No task active";
          }
          this.tasks = this.tasks.filter(t => t.id !== task.id);
          this.saveState();
          this.renderTasks();
        }
      });

      this.domTaskList.appendChild(li);
    });
  }

  addTask() {
    const name = this.domTaskInput.value.trim();
    const categoryId = this.domCategorySelect.value;
    if (!name) return;

    const newTask = {
      id: `task-${Date.now()}`,
      name: name,
      categoryId: categoryId,
      completed: false
    };

    this.tasks.push(newTask);
    this.saveState();
    
    // Clear Input
    this.domTaskInput.value = "";
    
    // Refresh Task list UI
    this.renderTasks();
  }

  getTaskTrackedTimeFormatted(taskId) {
    let seconds = 0;
    this.timeEntries.forEach(entry => {
      if (entry.taskId === taskId && entry.endTime) {
        seconds += (new Date(entry.endTime) - new Date(entry.startTime)) / 1000;
      }
    });

    // Add running focus
    if (this.activeTimeEntry && this.activeTimeEntry.taskId === taskId) {
      seconds += (new Date() - new Date(this.activeTimeEntry.startTime)) / 1000;
    }

    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    
    if (hrs > 0) {
      return `${hrs}h ${mins}m`;
    }
    return `${mins}m`;
  }

  // --- STATS & ANALYTICS VISUALIZER ---
  updateDashboardStats() {
    this.domStatStreak.textContent = `${this.streak} ${this.streak === 1 ? 'day' : 'days'}`;
    
    // Calculate today's focus hours
    const today = new Date().toDateString();
    let secondsToday = 0;
    
    this.timeEntries.forEach(entry => {
      if (new Date(entry.startTime).toDateString() === today && entry.endTime) {
        secondsToday += (new Date(entry.endTime) - new Date(entry.startTime)) / 1000;
      }
    });

    if (this.activeTimeEntry && new Date(this.activeTimeEntry.startTime).toDateString() === today) {
      secondsToday += (new Date() - new Date(this.activeTimeEntry.startTime)) / 1000;
    }

    const hrs = Math.floor(secondsToday / 3600).toString().padStart(2, '0');
    const mins = Math.floor((secondsToday % 3600) / 60).toString().padStart(2, '0');
    const secs = Math.floor(secondsToday % 60).toString().padStart(2, '0');

    this.domStatTodayTime.textContent = `${hrs}:${mins}:${secs}`;
  }

  updateCharts() {
    this.drawCategoryChart();
    this.drawWeeklyChart();
    this.generateWisdomInsight();
  }

  drawCategoryChart() {
    const svg = document.getElementById("chart-categories");
    const legend = document.getElementById("chart-legend-container");
    svg.innerHTML = "";
    legend.innerHTML = "";

    // Calculate aggregated time per category
    const catTimes = { "1": 0, "2": 0, "3": 0, "4": 0 };
    let totalSeconds = 0;

    this.timeEntries.forEach(entry => {
      if (entry.endTime) {
        const task = this.tasks.find(t => t.id === entry.taskId) || DEFAULT_TASKS.find(t => t.id === entry.taskId);
        if (task && catTimes[task.categoryId] !== undefined) {
          const duration = (new Date(entry.endTime) - new Date(entry.startTime)) / 1000;
          catTimes[task.categoryId] += duration;
          totalSeconds += duration;
        }
      }
    });

    // Add active tracking session to chart calculations
    if (this.activeTimeEntry) {
      const task = this.tasks.find(t => t.id === this.activeTimeEntry.taskId);
      if (task && catTimes[task.categoryId] !== undefined) {
        const duration = (new Date() - new Date(this.activeTimeEntry.startTime)) / 1000;
        catTimes[task.categoryId] += duration;
        totalSeconds += duration;
      }
    }

    // Render Empty State if no time is tracked yet
    if (totalSeconds === 0) {
      svg.innerHTML = `
        <circle class="chart-ring-empty" cx="100" cy="100" r="70"></circle>
        <text x="100" y="105" text-anchor="middle" font-family="var(--font-sans)" font-size="12" fill="var(--color-text-dim)">No Focus Logs</text>
      `;
      legend.innerHTML = "<span class='legend-item'>No logs available</span>";
      return;
    }

    // Draw SVG Doughnut Chart arcs
    let accumulatedPercent = 0;
    const r = 70;
    const cx = 100;
    const cy = 100;
    const circ = 2 * Math.PI * r; // ~439.8

    Object.keys(CATEGORIES).forEach(catId => {
      const time = catTimes[catId];
      if (time === 0) return;

      const percentage = time / totalSeconds;
      const strokeLength = percentage * circ;
      const strokeOffset = circ - strokeLength + (accumulatedPercent * circ);

      // Create SVG circular slice
      const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      circle.setAttribute("cx", cx.toString());
      circle.setAttribute("cy", cy.toString());
      circle.setAttribute("r", r.toString());
      circle.setAttribute("class", "chart-ring-slice");
      circle.setAttribute("stroke", CATEGORIES[catId].color);
      circle.setAttribute("stroke-dasharray", `${strokeLength} ${circ}`);
      circle.setAttribute("stroke-dashoffset", strokeOffset.toString());
      circle.setAttribute("transform", `rotate(-90 ${cx} ${cy})`);
      
      // Hover text representation
      const percentText = Math.round(percentage * 100);
      circle.innerHTML = `<title>${CATEGORIES[catId].name}: ${percentText}% (${Math.round(time/60)}m)</title>`;
      svg.appendChild(circle);

      accumulatedPercent -= percentage;

      // Add to legend
      const legendItem = document.createElement("div");
      legendItem.className = "legend-item";
      legendItem.innerHTML = `
        <span class="legend-dot" style="background-color: ${CATEGORIES[catId].color}; box-shadow: 0 0 6px ${CATEGORIES[catId].color}"></span>
        <span>${CATEGORIES[catId].name} (${percentText}%)</span>
      `;
      legend.appendChild(legendItem);
    });

    // Add Center Summary text
    const totalHours = (totalSeconds / 3600).toFixed(1);
    const summaryText1 = document.createElementNS("http://www.w3.org/2000/svg", "text");
    summaryText1.setAttribute("x", cx.toString());
    summaryText1.setAttribute("y", "98");
    summaryText1.setAttribute("text-anchor", "middle");
    summaryText1.setAttribute("font-family", "var(--font-sans)");
    summaryText1.setAttribute("font-weight", "800");
    summaryText1.setAttribute("font-size", "22");
    summaryText1.setAttribute("fill", "var(--color-text)");
    summaryText1.textContent = `${totalHours}h`;

    const summaryText2 = document.createElementNS("http://www.w3.org/2000/svg", "text");
    summaryText2.setAttribute("x", cx.toString());
    summaryText2.setAttribute("y", "116");
    summaryText2.setAttribute("text-anchor", "middle");
    summaryText2.setAttribute("font-family", "var(--font-sans)");
    summaryText2.setAttribute("font-size", "10");
    summaryText2.setAttribute("font-weight", "600");
    summaryText2.setAttribute("fill", "var(--color-text-dim)");
    summaryText2.setAttribute("letter-spacing", "1px");
    summaryText2.textContent = "TOTAL FLOW";

    svg.appendChild(summaryText1);
    svg.appendChild(summaryText2);
  }

  drawWeeklyChart() {
    const svg = document.getElementById("chart-weekly");
    svg.innerHTML = "";

    // Generate gradient defs for the bars
    const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    defs.innerHTML = `
      <linearGradient id="barGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="var(--color-secondary)" />
        <stop offset="100%" stop-color="var(--color-primary)" />
      </linearGradient>
    `;
    svg.appendChild(defs);

    // Get focus hours for the last 7 days (including today)
    const days = [];
    const dayLabels = [];
    const now = new Date();

    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      days.push(d.toDateString());
      
      // Label like "Mon", "Tue"
      dayLabels.push(d.toLocaleDateString('en-US', { weekday: 'short' }));
    }

    const dayTotals = days.map(dayStr => {
      let seconds = 0;
      this.timeEntries.forEach(entry => {
        if (new Date(entry.startTime).toDateString() === dayStr && entry.endTime) {
          seconds += (new Date(entry.endTime) - new Date(entry.startTime)) / 1000;
        }
      });

      if (this.activeTimeEntry && new Date(this.activeTimeEntry.startTime).toDateString() === dayStr) {
        seconds += (new Date() - new Date(this.activeTimeEntry.startTime)) / 1000;
      }
      return seconds / 3600; // in hours
    });

    const maxHours = Math.max(...dayTotals, 4); // default scale up to 4 hrs min
    
    // Draw Axis Grid
    const chartHeight = 140;
    const chartWidth = 280;
    const startX = 25;
    const startY = 15;

    // Grid lines for increments
    for (let i = 1; i <= 3; i++) {
      const yVal = startY + chartHeight - (i * chartHeight / 4);
      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("x1", startX.toString());
      line.setAttribute("y1", yVal.toString());
      line.setAttribute("x2", (startX + chartWidth).toString());
      line.setAttribute("y2", yVal.toString());
      line.setAttribute("class", "chart-axis-line");
      line.setAttribute("stroke-dasharray", "4 4");
      svg.appendChild(line);
    }

    // Draw Bars
    const barWidth = 24;
    const barSpacing = (chartWidth - (barWidth * 7)) / 6;

    for (let i = 0; i < 7; i++) {
      const val = dayTotals[i];
      const barHeight = (val / maxHours) * chartHeight;
      const x = startX + i * (barWidth + barSpacing);
      const y = startY + chartHeight - barHeight;

      // Draw Bar Rect
      const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      rect.setAttribute("x", x.toString());
      rect.setAttribute("y", y.toString());
      rect.setAttribute("width", barWidth.toString());
      rect.setAttribute("height", barHeight.toString());
      rect.setAttribute("class", "bar-rect");
      rect.innerHTML = `<title>${dayLabels[i]}: ${val.toFixed(2)} hours</title>`;
      svg.appendChild(rect);

      // Label under Bar
      const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
      label.setAttribute("x", (x + barWidth / 2).toString());
      label.setAttribute("y", (startY + chartHeight + 15).toString());
      label.setAttribute("class", "chart-text");
      label.textContent = dayLabels[i];
      svg.appendChild(label);

      // Value above Bar if not zero
      if (val > 0.1) {
        const valTxt = document.createElementNS("http://www.w3.org/2000/svg", "text");
        valTxt.setAttribute("x", (x + barWidth / 2).toString());
        valTxt.setAttribute("y", (y - 5).toString());
        valTxt.setAttribute("class", "chart-text");
        valTxt.setAttribute("fill", "var(--color-text)");
        valTxt.textContent = `${val.toFixed(1)}h`;
        svg.appendChild(valTxt);
      }
    }

    // Baseline axis
    const axis = document.createElementNS("http://www.w3.org/2000/svg", "line");
    axis.setAttribute("x1", (startX - 5).toString());
    axis.setAttribute("y1", (startY + chartHeight).toString());
    axis.setAttribute("x2", (startX + chartWidth + 5).toString());
    axis.setAttribute("y2", (startY + chartHeight).toString());
    axis.setAttribute("stroke", "rgba(255,255,255,0.15)");
    axis.setAttribute("stroke-width", "1.5");
    svg.appendChild(axis);
  }

  generateWisdomInsight() {
    let dwHours = 0;
    let meetingsHours = 0;
    let learningHours = 0;
    let totalSecs = 0;

    this.timeEntries.forEach(entry => {
      if (entry.endTime) {
        const task = this.tasks.find(t => t.id === entry.taskId) || DEFAULT_TASKS.find(t => t.id === entry.taskId);
        if (task) {
          const duration = (new Date(entry.endTime) - new Date(entry.startTime)) / 1000;
          totalSecs += duration;
          if (task.categoryId === "1") dwHours += duration;
          if (task.categoryId === "2") meetingsHours += duration;
          if (task.categoryId === "4") learningHours += duration;
        }
      }
    });

    if (totalSecs === 0) {
      this.domWisdomInsight.textContent = "Start tracking tasks to generate neural focus analytics.";
      return;
    }

    dwHours = dwHours / 3600;
    meetingsHours = meetingsHours / 3600;
    learningHours = learningHours / 3600;
    const totalHours = totalSecs / 3600;

    let tip = "";
    if (dwHours / totalHours > 0.6) {
      tip = `Deep Work comprises ${Math.round((dwHours/totalHours)*100)}% of your focus dashboard. Your surgical flow state is outstanding. Keep blocking distractions.`;
    } else if (meetingsHours / totalHours > 0.4) {
      tip = `Meetings have taken up ${Math.round((meetingsHours/totalHours)*100)}% of your day. Consider introducing 'Focus blocks' (90-minute blocks of Deep Work) to balance building vs. syncs.`;
    } else if (learningHours / totalHours > 0.35) {
      tip = `Outstanding! You spent ${Math.round((learningHours/totalHours)*100)}% of your logged time on Skill Learning. Compounding knowledge yields exponential leverage.`;
    } else if (totalHours > 5) {
      tip = "Strong focus day logged! Maintain balance: get 20 mins of physical motion or outdoor walk to prevent cognitive load fatigue.";
    } else {
      tip = "Every tracked minute compounds. Pick your most critical task, start a 25-minute Pomodoro, and shut down secondary tabs.";
    }

    this.domWisdomInsight.textContent = tip;
  }

  // --- AUDIO SYNTHESIZER (WEB AUDIO API) ---
  initAudioContext() {
    if (this.audioCtx) return;
    this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }

  selectAmbientSound(soundName) {
    this.domSoundCards.forEach(card => {
      card.classList.toggle("active", card.getAttribute("data-sound") === soundName);
    });

    this.ambientSoundName = soundName;

    if (this.timerState === "running") {
      this.stopAmbientSoundSynth();
      this.startAmbientSoundSynth();
    }
  }

  startAmbientSoundSynth() {
    if (!this.audioCtx || this.ambientSoundName === "none") return;
    
    // Resume context if suspended by browser
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }

    this.activeSynthesizer = this.createAmbientSynthesizer(this.ambientSoundName);
    if (this.activeSynthesizer) {
      this.activeSynthesizer.start(this.ambientVolume);
    }
  }

  stopAmbientSoundSynth() {
    if (this.activeSynthesizer) {
      this.activeSynthesizer.stop();
      this.activeSynthesizer = null;
    }
  }

  // Soundscape DSP Builders
  createAmbientSynthesizer(soundType) {
    const ctx = this.audioCtx;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0, ctx.currentTime);
    masterGain.connect(ctx.destination);

    let activeNodes = [];
    let intervalId = null;

    // Helper: Pink/White Noise Generator
    const createNoiseBuffer = (color) => {
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;

      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        if (color === "pink") {
          // Pink noise filter approximation
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
          data[i] *= 0.11; // compensation
          b6 = white * 0.115926;
        } else if (color === "brown") {
          // Brownian noise (low pass filtered)
          b0 = (b0 + (0.02 * white)) / 1.02;
          data[i] = b0 * 3.5;
        } else {
          // White
          data[i] = white;
        }
      }
      return buffer;
    };

    if (soundType === "rain") {
      // Forest Rain Synthesis:
      // Heavy pink noise rumble + random high freq water droplet sounds
      const noise = ctx.createBufferSource();
      noise.buffer = createNoiseBuffer("pink");
      noise.loop = true;
      
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = "lowpass";
      rainFilter.frequency.value = 800; // soft rain filter

      noise.connect(rainFilter);
      rainFilter.connect(masterGain);
      activeNodes.push(noise);

      // Droplet generator
      intervalId = setInterval(() => {
        if (ctx.state === 'closed') return;
        const osc = ctx.createOscillator();
        const dropGain = ctx.createGain();
        
        osc.type = "sine";
        // Sporadic frequency
        osc.frequency.setValueAtTime(1000 + Math.random() * 800, ctx.currentTime);
        
        dropGain.gain.setValueAtTime(0, ctx.currentTime);
        dropGain.gain.linearRampToValueAtTime(0.02 + Math.random() * 0.03, ctx.currentTime + 0.02);
        dropGain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.2);

        osc.connect(dropGain);
        dropGain.connect(masterGain);
        
        osc.start();
        osc.stop(ctx.currentTime + 0.3);
      }, 350);

    } else if (soundType === "cafe") {
      // Cafe Ambience: Low Brownian rumble + random chatter bursts (filtered bells)
      const rumble = ctx.createBufferSource();
      rumble.buffer = createNoiseBuffer("brown");
      rumble.loop = true;

      const rumbleFilter = ctx.createBiquadFilter();
      rumbleFilter.type = "lowpass";
      rumbleFilter.frequency.value = 250; // low frequency ambient hum

      rumble.connect(rumbleFilter);
      rumbleFilter.connect(masterGain);
      activeNodes.push(rumble);

      // Occasional cup clinks / chimes
      intervalId = setInterval(() => {
        if (ctx.state === 'closed') return;
        const osc = ctx.createOscillator();
        const clinkGain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(2200 + Math.random() * 1000, ctx.currentTime);
        
        clinkGain.gain.setValueAtTime(0, ctx.currentTime);
        clinkGain.gain.linearRampToValueAtTime(0.015, ctx.currentTime + 0.005);
        clinkGain.gain.exponentialRampToValueAtTime(0.00001, ctx.currentTime + 0.8);
        
        osc.connect(clinkGain);
        clinkGain.connect(masterGain);
        osc.start();
        osc.stop(ctx.currentTime + 0.9);
      }, 1800);

    } else if (soundType === "waves") {
      // Binaural waves: 150Hz left, 160Hz right to create a 10Hz Alpha flow wave
      const pannerLeft = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      const pannerRight = ctx.createStereoPanner ? ctx.createStereoPanner() : null;

      const oscLeft = ctx.createOscillator();
      oscLeft.frequency.value = 150;
      oscLeft.type = "sine";

      const oscRight = ctx.createOscillator();
      oscRight.frequency.value = 160;
      oscRight.type = "sine";

      const lowHumGain = ctx.createGain();
      lowHumGain.gain.value = 0.15; // low hum

      if (pannerLeft && pannerRight) {
        pannerLeft.pan.setValueAtTime(-1, ctx.currentTime);
        pannerRight.pan.setValueAtTime(1, ctx.currentTime);
        
        oscLeft.connect(pannerLeft);
        pannerLeft.connect(lowHumGain);

        oscRight.connect(pannerRight);
        pannerRight.connect(lowHumGain);
      } else {
        oscLeft.connect(lowHumGain);
        oscRight.connect(lowHumGain);
      }

      lowHumGain.connect(masterGain);
      activeNodes.push(oscLeft, oscRight);
      
      // Pink noise sea wave sweeps
      const wave = ctx.createBufferSource();
      wave.buffer = createNoiseBuffer("pink");
      wave.loop = true;

      const waveFilter = ctx.createBiquadFilter();
      waveFilter.type = "lowpass";
      waveFilter.frequency.setValueAtTime(200, ctx.currentTime);

      const waveGain = ctx.createGain();
      waveGain.gain.setValueAtTime(0.05, ctx.currentTime);

      wave.connect(waveFilter);
      waveFilter.connect(waveGain);
      waveGain.connect(masterGain);
      activeNodes.push(wave);

      // Periodical wave sweep oscillation LFO
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.08; // 12 second swell periods
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 350; // modulating filter freq

      lfo.connect(lfoGain);
      lfoGain.connect(waveFilter.frequency);
      lfo.start();
      activeNodes.push(lfo);
    }

    return {
      start: (volume) => {
        activeNodes.forEach(node => {
          if (node.start) node.start();
        });
        // Fade in
        masterGain.gain.linearRampToValueAtTime(volume * 0.3, ctx.currentTime + 1.5);
      },
      stop: () => {
        if (intervalId) clearInterval(intervalId);
        // Fade out to avoid audio click pops
        try {
          masterGain.gain.cancelScheduledValues(ctx.currentTime);
          masterGain.gain.setValueAtTime(masterGain.gain.value, ctx.currentTime);
          masterGain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.3);
          
          setTimeout(() => {
            activeNodes.forEach(node => {
              try { node.stop(); } catch(e){}
            });
          }, 350);
        } catch(e) {
          activeNodes.forEach(node => {
            try { node.stop(); } catch(e){}
          });
        }
      },
      setVolume: (volume) => {
        masterGain.gain.linearRampToValueAtTime(volume * 0.3, ctx.currentTime + 0.2);
      }
    };
  }

  playCompletionSound() {
    this.initAudioContext();
    const ctx = this.audioCtx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.setValueAtTime(880.00, ctx.currentTime + 0.15); // A5
    osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.3); // D6

    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.2, ctx.currentTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.9);

    osc.connect(gain);
    gain.connect(ctx.destination);
    
    osc.start();
    osc.stop(ctx.currentTime + 1.0);
  }

  // --- INITIAL RENDERS ---
  render() {
    this.renderTasks();
    this.renderTimerDisplay();
  }
}

// Initialise App once page is fully loaded
window.addEventListener("DOMContentLoaded", () => {
  window.app = new FocusFlowApp();
});
