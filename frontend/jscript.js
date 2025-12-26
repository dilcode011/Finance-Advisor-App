let expenses = [];
let chart;
let trendChart;

const API_BASE_URL = 'http://127.0.0.1:5000';

document.addEventListener("DOMContentLoaded", () => {

    const loginBtn = document.getElementById("loginBtn");
    const signupBtn = document.getElementById("signupBtn");
    const logoutBtn = document.getElementById("logoutBtn");
    const loginModal = document.getElementById("loginModal");
    const signupModal = document.getElementById("signupModal");
    const closeLoginBtn = document.getElementById("closeLogin");
    const closeSignupBtn = document.getElementById("closeSignup");
    const loginForm = document.getElementById("loginForm");
    const signupForm = document.getElementById("signupForm");
    const googleSignupBtn = document.getElementById("googleSignup");
    const authButtons = document.getElementById("authButtons");
    const userInfo = document.getElementById("userInfo");
    const welcomeUserSpan = document.getElementById("welcomeUser");
    const welcomeBanner = document.getElementById("welcomeBanner");
    const dashboard = document.getElementById("dashboard");
    const promptToLogin = document.getElementById("promptToLogin");
    const expenseForm = document.getElementById("expenseForm");
    const predictBtn = document.getElementById("predictBtn");
    const joinUsBtn = document.getElementById("joinUsBtn");
    const toggleButton = document.getElementById("darkModeToggle");
    const html = document.documentElement;

    const openModal = (modal) => modal.style.display = 'block';
    const closeModal = (modal) => modal.style.display = 'none';

    if (loginBtn) loginBtn.addEventListener("click", () => openModal(loginModal));
    if (signupBtn) signupBtn.addEventListener("click", () => openModal(signupModal));
    if (joinUsBtn) joinUsBtn.addEventListener("click", () => openModal(signupModal));
    if (closeLoginBtn) closeLoginBtn.addEventListener("click", () => closeModal(loginModal));
    if (closeSignupBtn) closeSignupBtn.addEventListener("click", () => closeModal(signupModal));
    window.addEventListener("click", (event) => {
        if (event.target === loginModal) closeModal(loginModal);
        if (event.target === signupModal) closeModal(signupModal);
    });

    async function apiCall(endpoint, method = 'GET', body = null) {
        const options = {
            method,
            headers: { 'Content-Type': 'application/json' },
        };
        if (body) {
            options.body = JSON.stringify(body);
        }
        options.credentials = 'include';

        try {
            const response = await fetch(`${API_BASE_URL}${endpoint}`, options);
            if (!response.ok) {
                let errorData;
                try {
                    errorData = await response.json();
                } catch (e) {
                    errorData = { message: `HTTP error! status: ${response.status}` };
                }
                console.error('API Error:', errorData);
                alert(`Error: ${errorData.message || 'Unknown error'}`);
                return null;
            }
            return await response.json();
        } catch (error) {
            console.error('Network or fetch error:', error);
            alert(`Network error: ${error.message}. Is the backend server running?`);
            return null;
        }
    }

    const handleLogin = (userData) => {
        authButtons.style.display = 'none';
        userInfo.style.display = 'flex';
        welcomeUserSpan.textContent = `Welcome, ${userData.name}!`;
        welcomeBanner.innerHTML = `Welcome back, <span class="handwriting">${userData.name}</span>!`;
        welcomeBanner.style.display = 'block';
        promptToLogin.style.display = 'none';
        dashboard.style.display = 'grid';
        initializeDashboard();
        closeModal(loginModal);
        closeModal(signupModal);
    };

    const handleLogout = async () => {
        const result = await apiCall('/logout', 'POST');
        if (result && result.success) {
            authButtons.style.display = 'flex';
            userInfo.style.display = 'none';
            welcomeBanner.style.display = 'none';
            promptToLogin.style.display = 'block';
            dashboard.style.display = 'none';
            expenses = [];
            updateTable();
            if (chart) chart.destroy();
            if (trendChart) trendChart.destroy();
            if (document.getElementById("prediction")) {
                document.getElementById("prediction").innerText = "Login to see prediction.";
            }
            console.log("Logged out");
        } else {
            alert("Logout failed on server. Please try again.");
        }
    };

    if (loginForm) {
        loginForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            const email = document.getElementById("email").value;
            const password = document.getElementById("password").value;
            const result = await apiCall('/login', 'POST', { email, password });

            if (result && result.success) {
                handleLogin(result.user);
                loginForm.reset();
            } else {
                console.error("Login failed:", result ? result.message : 'Unknown error');
            }
        });
    }

    if (signupForm) {
        signupForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            const email = document.getElementById("signup-email").value;
            const password = document.getElementById("signup-password").value;
            const result = await apiCall('/signup', 'POST', { email, password });

            if (result && result.success) {
                alert(result.message);
                closeModal(signupModal);
                openModal(loginModal);
                signupForm.reset();
            } else {
                console.error("Signup failed:", result ? result.message : 'Unknown error');
            }
        });
    }

    if (googleSignupBtn) {
        googleSignupBtn.addEventListener("click", () => {
            handleLogin({ id: 'google_user_id', name: 'User' });
            closeModal(signupModal);
        });
    }

    if (logoutBtn) {
        logoutBtn.addEventListener("click", handleLogout);
    }

    if (document.getElementById("text")) {
        let typingEffect = new Typed("#text", {
            strings: ["FinAdvisor", "Analyst", "Partner"],
            loop: true, typeSpeed: 100, backSpeed: 50, backDelay: 1000
        });
    }

    if (toggleButton) {
        function setToggleState(isDarkMode) {
            html.classList.toggle("dark-mode", isDarkMode);
            toggleButton.textContent = isDarkMode ? "☀️" : "🌙";
        }
        const savedPreference = localStorage.getItem("darkMode");
        setToggleState(savedPreference === "true");
        toggleButton.addEventListener("click", () => {
            const newState = !html.classList.contains("dark-mode");
            if (!document.startViewTransition) {
                setToggleState(newState);
                localStorage.setItem("darkMode", newState);
                return;
            }
            document.startViewTransition(() => {
                setToggleState(newState);
                localStorage.setItem("darkMode", newState);
            });
        });
    }

    async function initializeDashboard() {
        const result = await apiCall('/expenses', 'GET');
        if (result && result.success) {
            expenses = result.expenses;
            updateTable();
            updateChart();
            updateTrendChart();

            populateHistoryDropdown();
            setupHistoryListeners();

        } else {
            console.error("Failed to load initial expenses.");
            expenses = [];
            updateTable();
        }
    }

    if (expenseForm) {
        expenseForm.addEventListener("submit", async function (e) {
            e.preventDefault();
            const date = document.getElementById("date").value;
            const category = document.getElementById("category").value;
            const amount = document.getElementById("amount").value;

            const result = await apiCall('/expenses', 'POST', { date, category, amount });

            if (result && result.success && result.expense) {
                expenses.unshift(result.expense);
                updateTable();
                updateChart();
                updateTrendChart();

                populateHistoryDropdown();

                expenseForm.reset();
                console.log("Expense added successfully via API");
            } else {
                console.error("Failed to add expense via API");
            }
        });
    }

    if (predictBtn) {
        predictBtn.addEventListener("click", async () => {
            const predictionEl = document.getElementById("prediction");
            predictionEl.innerText = "Calculating...";
            const result = await apiCall('/predict', 'GET');
            if (result && result.success) {
                predictionEl.innerText = `Predicted next month: ₹${result.prediction.toFixed(2)}`;
            } else {
                predictionEl.innerText = result ? result.message : "Prediction failed.";
            }
        });
    }

    function updateTable() {
        const tbody = document.querySelector("#expenseTable tbody");
        if (tbody) {
            expenses.sort((a, b) => new Date(b.date) - new Date(a.date));
            tbody.innerHTML = expenses.map(exp => `
                <tr>
                    <td>${exp.date}</td>
                    <td>${exp.category}</td>
                    <td>₹${parseFloat(exp.amount).toFixed(2)}</td>
                </tr>`).join('');
        }
    }

    const openAboutBtn = document.getElementById("openAbout");
    const closeAboutBtn = document.getElementById("closeAbout");
    const aboutSidebar = document.getElementById("aboutSidebar");

    function setAboutOpen(open) {
        if (!aboutSidebar) return;
        aboutSidebar.classList.toggle("open", !!open);
        aboutSidebar.setAttribute("aria-hidden", (!open).toString());
    }

    if (openAboutBtn && aboutSidebar) {
        openAboutBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            setAboutOpen(true);
        });
    }

    if (closeAboutBtn && aboutSidebar) {
        closeAboutBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            setAboutOpen(false);
        });
    }

    document.addEventListener("click", (e) => {
        if (!aboutSidebar) return;
        if (!aboutSidebar.classList.contains("open")) return;
        if (!aboutSidebar.contains(e.target) && e.target !== openAboutBtn) {
            setAboutOpen(false);
        }
    });

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && aboutSidebar && aboutSidebar.classList.contains("open")) {
            setAboutOpen(false);
        }
    });

    function updateChart() {
        const summary = {};
        const now = new Date();
        const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

        expenses.forEach(exp => {
            if (exp.date.startsWith(currentMonthStr)) {
                summary[exp.category] = (summary[exp.category] || 0) + parseFloat(exp.amount);
            }
        });

        const ctx = document.getElementById("summaryChart").getContext("2d");
        if (chart) chart.destroy();

        chart = new Chart(ctx, {
            type: "pie",
            data: {
                labels: Object.keys(summary),
                datasets: [{
                    data: Object.values(summary),
                    backgroundColor: ['#ff6384', '#36a2eb', '#ffce56', '#4bc0c0', '#9966ff', '#ff9f40', '#c9cbcf']
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { position: 'top' },
                    title: { display: true, text: 'Current Month Expenses by Category' }
                }
            }
        });
    }

    async function updateTrendChart() {
        const result = await apiCall('/monthly_trends', 'GET');
        if (result && result.success) {
            const trends = result.trends;
            const labels = Object.keys(trends).sort();
            const data = labels.map(label => trends[label]);

            const canvas = document.getElementById("trendChart");
            if (!canvas) return;

            const ctx = canvas.getContext("2d");
            if (trendChart) trendChart.destroy();

            trendChart = new Chart(ctx, {
                type: 'line',
                data: {
                    labels: labels,
                    datasets: [{
                        label: 'Total Monthly Expense',
                        data: data,
                        borderColor: 'rgb(75, 192, 192)',
                        tension: 0.1,
                        fill: false
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        y: { beginAtZero: true, title: { display: true, text: 'Total Expense (₹)' } },
                        x: { title: { display: true, text: 'Month' } }
                    },
                    plugins: {
                        title: { display: true, text: 'Monthly Expense Trend' }
                    }
                }
            });
        }
    }

    function getPreviousMonth(currentMonthStr) {
        const [year, month] = currentMonthStr.split('-').map(Number);
        let prevYear = year;
        let prevMonth = month - 1;
        if (prevMonth === 0) {
            prevMonth = 12;
            prevYear -= 1;
        }
        return `${prevYear}-${String(prevMonth).padStart(2, '0')}`;
    }

    function getNextMonthName(currentMonthStr) {
        const [year, month] = currentMonthStr.split('-').map(Number);
        const date = new Date(year, month, 1);
        return date.toLocaleString('default', { month: 'long' });
    }

    function populateHistoryDropdown() {
        const dropdown = document.getElementById("historyMonth");
        if (!dropdown) return;

        dropdown.innerHTML = '<option value="">Select a month</option>';

        const months = new Set();
        expenses.forEach(exp => {
            if (exp.date) {
                months.add(exp.date.substring(0, 7));
            }
        });

        const sortedMonths = Array.from(months).sort().reverse();

        sortedMonths.forEach(month => {
            const option = document.createElement("option");
            option.value = month;
            option.textContent = month;
            dropdown.appendChild(option);
        });
    }

    function renderHistoryView(selectedMonth) {
        const tbody = document.querySelector("#historyTable tbody");
        const totalEl = document.getElementById("historyTotal");
        const actualEl = document.getElementById("historyActual");
        const predictEl = document.getElementById("historyPrediction");

        if (!tbody) return;

        if (!selectedMonth) {
            tbody.innerHTML = '';
            totalEl.textContent = "Total: ₹0.00";
            actualEl.textContent = "Actual Expenditure: ₹0.00";
            predictEl.textContent = "Predicted Next Month: ₹0.00";
            return;
        }

        const filteredExpenses = expenses.filter(exp => exp.date.startsWith(selectedMonth));
        filteredExpenses.sort((a, b) => new Date(b.date) - new Date(a.date));

        const currentTotal = filteredExpenses.reduce((sum, exp) => sum + parseFloat(exp.amount), 0);

        if (filteredExpenses.length === 0) {
            tbody.innerHTML = '<tr><td colspan="3" style="text-align: center;">No data found.</td></tr>';
        } else {
            tbody.innerHTML = filteredExpenses.map(exp => `
                <tr>
                    <td>${exp.date}</td>
                    <td>${exp.category}</td>
                    <td>₹${parseFloat(exp.amount).toFixed(2)}</td>
                </tr>
            `).join('');
        }

        const prevMonthStr = getPreviousMonth(selectedMonth);
        const prevMonthExpenses = expenses.filter(exp => exp.date.startsWith(prevMonthStr));
        const prevTotal = prevMonthExpenses.reduce((sum, exp) => sum + parseFloat(exp.amount), 0);

        let prediction = 0;
        if (filteredExpenses.length > 0 || prevMonthExpenses.length > 0) {
            prediction = (currentTotal + prevTotal) / 2;
        }

        const nextMonthName = getNextMonthName(selectedMonth);

        totalEl.textContent = `Total: ₹${currentTotal.toFixed(2)}`;
        actualEl.textContent = `Actual Expenditure: ₹${currentTotal.toFixed(2)}`;
        predictEl.innerHTML = `Predicted (${nextMonthName}): ₹${prediction.toFixed(2)}`;
    }

    function setupHistoryListeners() {
        const dropdown = document.getElementById("historyMonth");
        if (dropdown) {
            dropdown.addEventListener("change", (e) => {
                renderHistoryView(e.target.value);
            });
        }
    }

});