// Student Attendance Management System - API Integrated
class AttendanceSystem {
    constructor() {
        // Data will be loaded asynchronously from the API
        this.students = [];
        this.departments = [];
        this.currentDate = this.formatDate(new Date());

        // ATTENDANCE: We keep daily attendance data in Local Storage for simplicity, but use the API for reporting.
        this.attendance = JSON.parse(localStorage.getItem('attendance')) || {};
        this.attendanceThreshold = parseFloat(localStorage.getItem('attendanceThreshold')) || 75;

        // --- NEW: Authentication State ---
        this.isLoggedIn = localStorage.getItem('isLoggedIn') === 'true';
        // ---------------------------------

        this.migrateLegacyData();
        this.initAsync();
    }

    // --- Core Initialization ---

    async initAsync() {
        this.setupEventListeners();
        this.checkAuthentication(); // Check authentication first
        if (this.isLoggedIn) {
            await this.loadInitialData();
            this.updateCurrentDate();
            this.updateDashboard();
            this.populateCommonFilters(); // UPDATED: Renamed and added filters
            this.loadAttendanceForDate();
            this.populateFilters();
            this.setDefaultDates();
            this.updateSettingsTab();
            this.switchTab('dashboard');
        }
    }

    // --- NEW: Authentication Methods ---

    checkAuthentication() {
        const mainContent = document.getElementById('mainContent');
        const loginModal = document.getElementById('loginModal');
        const logoutBtn = document.getElementById('logoutBtn');

        if (this.isLoggedIn) {
            mainContent.classList.remove('hidden');
            loginModal.classList.add('hidden');
            logoutBtn.classList.remove('hidden');
            document.getElementById('welcomeMessage').textContent = `Welcome, Admin!`;
        } else {
            mainContent.classList.add('hidden');
            loginModal.classList.remove('hidden');
            logoutBtn.classList.add('hidden');
        }
    }

    async handleLogin(e) {
        e.preventDefault();
        const email = document.getElementById('loginEmail').value.trim();
        const password = document.getElementById('loginPassword').value.trim();
        const loginBtn = document.querySelector('#loginForm button[type="submit"]');

        if (!email || !password) {
            this.showNotification('Please enter both email and password.', 'error');
            return;
        }

        loginBtn.textContent = 'Logging in...';
        loginBtn.disabled = true;

        try {
            // --- SIMULATED API CALL FOR AUTHENTICATION ---
            const response = await fetch('/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });

            if (response.ok) {
                // Successful login
                this.isLoggedIn = true;
                localStorage.setItem('isLoggedIn', 'true');
                this.showNotification('Login successful!', 'success');
                // Re-initialize the app to load data and switch to dashboard
                await this.initAsync();
            } else {
                // Example: API returns a 401 for unauthorized
                const errorData = await response.json();
                throw new Error(errorData.error || 'Invalid credentials.');
            }
        } catch (error) {
            this.showNotification(`Login failed: ${error.message}`, 'error', 8000);
            console.error('Login Error:', error);
        } finally {
            loginBtn.textContent = 'Log In';
            loginBtn.disabled = false;
        }
    }

    handleLogout() {
        if (confirm('Are you sure you want to log out?')) {
            this.isLoggedIn = false;
            localStorage.setItem('isLoggedIn', 'false');
            this.showNotification('Logged out successfully.', 'info');
            this.checkAuthentication();
            // Clear or reset certain application state if necessary
            this.students = [];
            this.departments = [];
            document.getElementById('dashboard').innerHTML = this.getEmptyStateHtml('Dashboard', 'fas fa-home');
        }
    }

    getEmptyStateHtml(title, iconClass) {
        return `<div class="text-center py-16 text-gray-500">
            <i class="${iconClass} text-6xl mb-4"></i>
            <p class="text-xl mb-4">${title} data not available. Please log in or add data.</p>
        </div>`;
    }

    // --- Utility Functions ---

    formatDate(date) {
        return date.toISOString().split('T')[0];
    }

    formatDisplayDate(dateStr) {
        const date = new Date(dateStr + 'T00:00:00');
        return date.toLocaleDateString('en-US', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
    }

    generateId() {
        return Date.now().toString(36) + Math.random().toString(36).substr(2);
    }

    migrateLegacyData() {
        // UPDATED: Default sections to include A, B, C, D, E
        const defaultSections = ['A', 'B', 'C', 'D', 'E'];
        this.departments.forEach(dept => {
            if (!dept.sections) dept.sections = defaultSections;
        });
    }

    updateCurrentDate() {
        document.getElementById('currentDate').textContent = this.formatDisplayDate(this.currentDate);
    }

    setDefaultDates() {
        const today = this.currentDate;
        const lastWeek = new Date();
        lastWeek.setDate(lastWeek.getDate() - 7);

        document.getElementById('attendanceDate').value = today;
        document.getElementById('reportStartDate').value = this.formatDate(lastWeek);
        document.getElementById('reportEndDate').value = today;
    }

    // --- Event Listeners and Tab Switching ---

    setupEventListeners() {
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', () => this.switchTab(btn.dataset.tab));
        });

        // --- NEW: Login Form Listener ---
        document.getElementById('loginForm').addEventListener('submit', (e) => this.handleLogin(e));
        document.getElementById('logoutBtn').addEventListener('click', () => this.handleLogout());
        // --------------------------------

        document.getElementById('addStudentForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.addStudent();
        });

        document.getElementById('addDepartmentForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.addDepartment();
        });

        document.getElementById('studentSearch').addEventListener('input', () => this.filterStudents());
        document.getElementById('departmentFilter').addEventListener('change', () => this.filterStudents());
        document.getElementById('classFilter').addEventListener('change', () => this.filterStudents());

        document.getElementById('addStudentModal').addEventListener('click', (e) => {
            if (e.target.id === 'addStudentModal') {
                this.hideAddStudentModal();
            }
        });

        document.getElementById('addDepartmentModal').addEventListener('click', (e) => {
            if (e.target.id === 'addDepartmentModal') {
                this.hideAddDepartmentModal();
            }
        });

        // --- Input for section options ---
        const studentDepartmentSelect = document.getElementById('studentDepartment');
        if (studentDepartmentSelect) {
            studentDepartmentSelect.addEventListener('change', () => this.updateSectionOptions());
        }

        // Attendance Filter Listeners
        document.getElementById('attendanceDeptFilter').addEventListener('change', () => this.loadAttendanceForDate());
        document.getElementById('attendanceSectionFilter').addEventListener('change', () => this.loadAttendanceForDate());

        // NEW: Report Filter Listeners
        document.getElementById('reportDeptFilter')?.addEventListener('change', () => this.generateReport());
        document.getElementById('reportSectionFilter')?.addEventListener('change', () => this.generateReport());

        // NEW: Leaderboard Filter Listeners
        document.getElementById('leaderboardDeptFilter')?.addEventListener('change', () => this.loadLeaderboard());
        document.getElementById('leaderboardSectionFilter')?.addEventListener('change', () => this.loadLeaderboard());
    }

    switchTab(tabName) {
        if (!this.isLoggedIn) {
            this.showNotification('Please log in to access the system.', 'error');
            return;
        }

        // Updated Color for tab switching
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.remove('bg-indigo-600', 'text-white');
            btn.classList.add('bg-gray-200', 'text-gray-700', 'hover:bg-gray-300');
        });

        const activeBtn = document.querySelector(`[data-tab="${tabName}"]`);
        if (activeBtn) {
            activeBtn.classList.remove('bg-gray-200', 'text-gray-700', 'hover:bg-gray-300');
            activeBtn.classList.add('bg-indigo-600', 'text-white');
        }

        document.querySelectorAll('.tab-content').forEach(content => {
            content.classList.remove('active');
            content.classList.add('hidden');
        });

        const activeContent = document.getElementById(tabName);
        if (activeContent) {
            activeContent.classList.add('active');
            activeContent.classList.remove('hidden');
        }

        switch (tabName) {
            case 'dashboard':
                this.updateDashboard();
                break;
            case 'students':
                this.loadStudents(true);
                break;
            case 'departments':
                this.loadDepartments(true);
                break;
            case 'attendance':
                this.populateCommonFilters(); // Repopulate in case departments changed
                this.loadAttendanceForDate();
                break;
            case 'leaderboard':
                this.populateCommonFilters(); // Repopulate filters
                this.loadLeaderboard();
                break;
            case 'settings':
                this.updateSettingsTab();
                break;
            case 'reports':
                this.populateCommonFilters(); // Repopulate filters
                this.generateReport();
                break;
        }
    }

    // --- Dashboard & Reporting ---

    updateDashboard() {
        const totalStudents = this.students.length;
        const totalDepartments = this.departments.length;

        const todayAttendance = this.attendance[this.currentDate] || {};
        const presentToday = Object.values(todayAttendance).filter(status => status === 'P').length;
        const absentToday = totalStudents - presentToday;
        const attendanceRate = totalStudents > 0 ? ((presentToday / totalStudents) * 100).toFixed(1) : 0;

        document.getElementById('totalStudents').textContent = totalStudents;
        document.getElementById('totalDepartments').textContent = totalDepartments;
        document.getElementById('todayPresent').textContent = presentToday;
        document.getElementById('todayAbsent').textContent = absentToday;
        document.getElementById('attendanceRate').textContent = `${attendanceRate}%`;

        this.updateWeeklyAverage();
        this.updateRecentActivity(todayAttendance);
    }

    async loadInitialData() {
        try {
            // Fetch Students
            const studentResponse = await fetch('/api/students');
            this.students = await studentResponse.json();

            // Fetch Departments
            const deptResponse = await fetch('/api/departments');
            this.departments = await deptResponse.json();

            // Fetch Settings
            const settingsResponse = await fetch('/api/settings');
            const settings = await settingsResponse.json();
            if (settings && settings.attendance_threshold) {
                this.attendanceThreshold = settings.attendance_threshold;
                localStorage.setItem('attendanceThreshold', this.attendanceThreshold);
            }

            console.log('✅ Initial data loaded from API.');
        } catch (error) {
            this.showNotification('Error loading initial data from server. Is the Node server running?', 'error', 10000);
            console.error('API Load Error:', error);
            this.students = JSON.parse(localStorage.getItem('students')) || [];
            this.departments = JSON.parse(localStorage.getItem('departments')) || [];
        }
    }

    updateWeeklyAverage() {
        document.getElementById('weeklyAverage').textContent = `N/A`;
    }

    updateRecentActivity(todayAttendance) {
        const list = document.getElementById('recentActivityList');
        list.innerHTML = '';

        const activities = [];
        for (const [studentId, status] of Object.entries(todayAttendance)) {
            // Must use '==' for comparison since dbId is string from attendance object key, student.id is a number from API
            const student = this.students.find(s => s.id == studentId);
            if (student) {
                activities.push({
                    name: student.name,
                    status: status,
                    time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
                });
            }
        }

        if (activities.length === 0) {
            list.innerHTML = `
                <div class="text-center py-8 text-gray-500">
                    <i class="fas fa-clock text-4xl mb-3"></i>
                    <p>No attendance marked today</p>
                </div>
            `;
            return;
        }

        activities.forEach(activity => {
            const icon = activity.status === 'P' ? 'fa-check text-green-500' : 'fa-times text-red-500';
            const statusText = activity.status === 'P' ? 'Present' : 'Absent';
            list.innerHTML += `
                <div class="flex items-center justify-between p-3 bg-white border rounded-lg">
                    <div class="flex items-center">
                        <i class="fas ${icon} mr-3"></i>
                        <span class="text-gray-900">${activity.name}</span>
                    </div>
                    <span class="text-sm text-gray-500">${statusText} at ${activity.time}</span>
                </div>
            `;
        });
    }

    // --- Settings & Alerts Management (API Integration) ---

    async updateAttendanceThreshold(value) {
        const threshold = parseFloat(value);
        if (threshold >= 0 && threshold <= 100) {

            try {
                const response = await fetch('/api/settings', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ attendance_threshold: threshold })
                });

                if (!response.ok) throw new Error('Failed to update settings on server.');

                this.attendanceThreshold = threshold;
                localStorage.setItem('attendanceThreshold', this.attendanceThreshold);

                this.updateSettingsTab();
                this.loadStudents();
                this.showNotification(`Attendance threshold set to ${threshold}%`, 'success');
            } catch (error) {
                this.showNotification(`Error updating threshold: ${error.message}`, 'error');
                console.error('Settings API Error:', error);
            }

        } else {
            this.showNotification('Please enter a value between 0 and 100', 'error');
        }
    }

    updateSettingsTab() {
        const input = document.getElementById('attendanceThresholdInput');
        const display = document.getElementById('displayAttendanceThreshold');
        if (input) input.value = this.attendanceThreshold;
        if (display) display.textContent = `${this.attendanceThreshold}%`;
    }

    async runAttendanceAlerts() {
        let alertCount = 0;
        const shortAttendanceStudents = [];

        this.students.forEach(student => {
            const metrics = this.calculateAttendanceMetrics(student.id);
            if (metrics.percentage < this.attendanceThreshold) {
                alertCount++;
                shortAttendanceStudents.push({
                    name: student.name,
                    id: student.studentid,
                    email: student.email, // Student Email
                    parentemail: student.parentemail, // NEW: Parent Email
                    percentage: metrics.percentage.toFixed(1),
                    requiredPercentage: this.attendanceThreshold
                });
            }
        });

        if (alertCount === 0) {
            this.showNotification('✅ All students meet the minimum attendance threshold!', 'success');
            return;
        }

        let alertMessage = `⚠️ **CRITICAL ALERT: ${alertCount} Student(s) Below ${this.attendanceThreshold}% Attendance Threshold**\n\n`;
        shortAttendanceStudents.forEach(s => {
            alertMessage += `**- ${s.name}** (${s.percentage}%): Student Email: ${s.email || 'N/A'}, Parent Email: ${s.parentemail || 'N/A'}.\n`;
        });

        this.showNotification(alertMessage, 'alert', 15000);

        try {
            // Filter to only send alerts for students with *at least one* email (student or parent)
            const alertsToSend = shortAttendanceStudents.filter(s => s.email || s.parentemail);

            if (alertsToSend.length === 0) {
                this.showNotification(`No valid email addresses found to send alerts for the ${alertCount} flagged students.`, 'info');
                return;
            }

            const response = await fetch('/api/alerts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ alerts: alertsToSend })
            });

            if (!response.ok) throw new Error('Server reported an issue sending alerts.');

            this.showNotification(`Successfully attempted to send ${alertsToSend.length} email alerts. Check console/server log for details.`, 'info');
            console.warn('--- SHORT ATTENDANCE ALERT LOG (Data sent to API) ---');
            console.table(alertsToSend);
            console.warn('-------------------------------------------------------');
        } catch (error) {
            this.showNotification(`Error contacting alert server: ${error.message}`, 'error');
            console.error('Alert API Error:', error);
        }
    }

    // --- Attendance Metrics & Comfort Zone Calculation ---

    calculateAttendanceMetrics(studentId) {
        const allDates = Object.keys(this.attendance).sort();
        let presentCount = 0;
        let totalCount = 0;

        for (const date of allDates) {
            if (this.attendance[date] && this.attendance[date][studentId]) {
                totalCount++;
                if (this.attendance[date][studentId] === 'P') {
                    presentCount++;
                }
            }
        }

        const percentage = totalCount > 0 ? (presentCount / totalCount) * 100 : 0;
        const requiredPercentage = this.attendanceThreshold;
        let comfortZoneRequirement = 0;

        if (percentage < requiredPercentage) {
            const R = requiredPercentage;
            const P = presentCount;
            const T = totalCount;

            // Formula for required consecutive attendance: ceil(((R * T) - (100 * P)) / (100 - R))
            if (100 - R !== 0) {
                comfortZoneRequirement = Math.ceil(((R * T) - (100 * P)) / (100 - R));
            } else {
                comfortZoneRequirement = (P < T) ? Infinity : 0;
            }

            if (comfortZoneRequirement < 0 || isNaN(comfortZoneRequirement)) comfortZoneRequirement = 1;
        }

        return {
            present: presentCount,
            total: totalCount,
            percentage: percentage,
            requiredPercentage: requiredPercentage,
            comfortZoneRequirement: comfortZoneRequirement
        };
    }

    // --- Student Management (API Integration) ---

    showAddStudentModal(student = null) {
        const modal = document.getElementById('addStudentModal');
        const form = document.getElementById('addStudentForm');
        const modalHeader = document.querySelector('#addStudentModal h2');
        form.reset();

        this.populateDepartmentOptions(document.getElementById('studentDepartment'));

        if (student) {
            modalHeader.textContent = 'Edit Student';
            form.dataset.editingId = student.id;
            document.getElementById('studentName').value = student.name;
            document.getElementById('studentId').value = student.studentid;
            document.getElementById('studentDepartment').value = student.department || '';

            this.updateSectionOptions();
            document.getElementById('studentSection').value = student.section || '';

            document.getElementById('studentClass').value = student.classname;
            document.getElementById('studentEmail').value = student.email || '';
            // Use parentemail
            document.getElementById('parentEmail').value = student.parentemail || '';
            // document.getElementById('parentPhoneNumber').value is now a hidden field, keeping it for safe measure
        } else {
            modalHeader.textContent = 'Add New Student';
            delete form.dataset.editingId;
            document.getElementById('studentSection').innerHTML = '<option value="">Select Section</option>';
        }
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }

    hideAddStudentModal() {
        const modal = document.getElementById('addStudentModal');
        modal.classList.remove('flex');
        modal.classList.add('hidden');
    }

    async addStudent() {
    const name = document.getElementById('studentName').value.trim();
    const studentid = document.getElementById('studentId').value.trim();  // Changed from studentid
    const department = document.getElementById('studentDepartment').value.trim();
    const section = document.getElementById('studentSection').value.trim();
    const classname = document.getElementById('studentClass').value.trim();  // Changed from classname
    const email = document.getElementById('studentEmail').value.trim();
    const parentemail = document.getElementById('parentEmail').value.trim();  // Changed from parentemail
    const editingId = document.getElementById('addStudentForm').dataset.editingId;

    if (!name || !studentid || !department || !section || !classname) {
        this.showNotification('Please fill in all required fields (*)', 'error');
        return;
    }

    if (!editingId && this.students.some(student => student.studentid === studentid)) {
        this.showNotification('Student ID already exists', 'error');
        return;
    }

    // Updated payload with correct field names matching backend
    const payload = { studentid, name, department, section, classname, email, parentemail };

    let url = '/api/students';
    let method = 'POST';
    let successMessage = 'Student added successfully';

    if (editingId) {
        url = `/api/students/${editingId}`;
        method = 'PUT';
        successMessage = 'Student updated successfully';
        payload.id = editingId;
    }

    try {
        const response = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || 'Server error occurred during save.');
        }

        this.showNotification(successMessage, 'success');

        await this.loadStudents(true);
        this.hideAddStudentModal();
        this.updateDashboard();
        this.populateFilters();
    } catch (error) {
        this.showNotification(`Error: ${error.message}`, 'error');
        console.error('Student API Error:', error);
    }
}


    editStudent(dbId) {
        // Must use '==' for comparison since dbId is string from the HTML data attribute
        const student = this.students.find(s => s.id == dbId);
        if (student) {
            this.showAddStudentModal(student);
        }
    }

    async removeStudent(dbId) {
        if (confirm('Are you sure you want to delete this student and all their attendance records?')) {
            try {
                const response = await fetch(`/api/students/${dbId}`, {
                    method: 'DELETE'
                });

                if (!response.ok) throw new Error('Server error occurred during deletion.');

                this.students = this.students.filter(s => s.id != dbId);

                Object.keys(this.attendance).forEach(date => {
                    // Must use '==' for comparison
                    if (this.attendance[date][dbId]) {
                        delete this.attendance[date][dbId];
                    }
                });
                this.saveAttendance();

                this.showNotification('Student and records deleted successfully', 'info');

                await this.loadStudents(true);
                this.updateDashboard();
            } catch (error) {
                this.showNotification(`Error deleting student: ${error.message}`, 'error');
                console.error('Student Delete API Error:', error);
            }
        }
    }

    async loadStudents(forceApiLoad = false) {
        if (forceApiLoad) {
            await this.loadInitialData();
        }
        this.filterStudents();
    }

    filterStudents() {
        const container = document.getElementById('studentsList');
        const searchValue = document.getElementById('studentSearch').value.toLowerCase();
        const deptFilter = document.getElementById('departmentFilter').value;
        const classFilter = document.getElementById('classFilter').value;

        if (this.students.length === 0) {
            container.innerHTML = `
                <div class="col-span-full text-center py-16 text-gray-500">
                    <i class="fas fa-users text-6xl mb-4"></i>
                    <p class="text-xl mb-4">No students added yet</p>
                    <button class="bg-indigo-600 text-white px-6 py-3 rounded-lg hover:bg-indigo-700 transition-colors" onclick="attendanceSystem.showAddStudentModal()">
                        Add First Student
                    </button>
                </div>
            `;
            return;
        }

        const filteredStudents = this.students.filter(student => {
            const matchesSearch = student.name.toLowerCase().includes(searchValue) ||
                (student.studentid && student.studentid.toLowerCase().includes(searchValue)) ||
                (student.department && student.department.toLowerCase().includes(searchValue));

            const matchesDept = !deptFilter || student.department === deptFilter;
            const matchesClass = !classFilter || student.classname === classFilter;

            return matchesSearch && matchesDept && matchesClass;
        });

        if (filteredStudents.length === 0) {
            container.innerHTML = `<div class="col-span-full text-center py-16 text-gray-500">
                                     <i class="fas fa-filter text-6xl mb-4"></i>
                                     <p class="text-xl">No students match your filter criteria.</p>
                                   </div>`;
            return;
        }


        const studentsHtml = filteredStudents.map(student => {
            const metrics = this.calculateAttendanceMetrics(student.id);
            const percentage = metrics.percentage.toFixed(1);
            const statusColor = percentage >= this.attendanceThreshold ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800';

            let comfortZoneHtml = '';
            if (metrics.comfortZoneRequirement === Infinity) {
                comfortZoneHtml = `
                    <div class="mt-3 p-3 bg-red-50 rounded-lg text-sm border-l-4 border-red-500">
                        <i class="fas fa-exclamation-circle mr-2 text-red-500"></i>
                        Attendance is **${percentage}%**. It is mathematically impossible to reach 100% attendance if you've already missed a class.
                    </div>
                `;
            } else if (metrics.comfortZoneRequirement > 0) {
                comfortZoneHtml = `
                    <div class="mt-3 p-3 bg-red-50 rounded-lg text-sm border-l-4 border-red-500">
                        <i class="fas fa-exclamation-triangle mr-2 text-red-500"></i>
                        To reach **${metrics.requiredPercentage}%** (Comfort Zone), you need **${metrics.comfortZoneRequirement}** more consecutive *Present* classes.
                    </div>
                `;
            } else if (metrics.total > 0) {
                comfortZoneHtml = `
                    <div class="mt-3 p-3 bg-green-50 rounded-lg text-sm border-l-4 border-green-500">
                        <i class="fas fa-check-circle mr-2 text-green-500"></i>
                        Attendance is **above** the comfort zone (${metrics.requiredPercentage}%). Good work!
                    </div>
                `;
            }

            return `
                <div class="bg-white rounded-lg shadow-lg p-6 hover:shadow-xl transition-all duration-300 hover:scale-105 animate-scale-in" data-student-id="${student.id}">
                    <div class="flex justify-between items-start mb-4">
                        <div>
                            <h3 class="text-xl font-bold text-gray-900">${student.name}</h3>
                            <p class="text-gray-600">ID: ${student.studentid}</p>
                        </div>
                        <div class="flex gap-2">
                            <button class="p-2 text-gray-600 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors" onclick="attendanceSystem.editStudent('${student.id}')">
                                <i class="fas fa-edit"></i>
                            </button>
                            <button class="p-2 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded transition-colors" onclick="attendanceSystem.removeStudent('${student.id}')">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </div>
                    
                    <div class="text-center mb-4 border-t border-b py-2">
                        <span class="text-4xl font-extrabold ${statusColor} px-3 py-1 rounded-lg">${percentage}%</span>
                        <p class="text-sm text-gray-500">(${metrics.present} / ${metrics.total} classes)</p>
                    </div>

                    <div class="space-y-2 text-sm text-gray-600">
                        <div><strong>Dept/Section:</strong> ${student.department || 'N/A'} / ${student.section || 'N/A'}</div>
                        <div><strong>Class:</strong> ${student.classname}</div>
                        ${student.email ? `<div><strong>Student Email:</strong> ${student.email}</div>` : ''}
                        ${student.parentemail ? `<div><strong>Parent Email:</strong> ${student.parentemail}</div>` : ''}
                    </div>
                    
                    ${comfortZoneHtml.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')}
                </div>
            `;
        }).join('');

        container.innerHTML = studentsHtml;
    }

    // --- Bulk Upload Management ---

    handleBulkStudentUpload(file) {
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const csvData = e.target.result;
                const newStudents = this.importStudentsFromCSV(csvData);

                if (newStudents.length > 0) {
                    this.processBulkUpload(newStudents);
                } else {
                    this.showNotification('No valid students found in the CSV file or all IDs already exist.', 'info');
                }
            } catch (error) {
                console.error(error);
                this.showNotification('Error processing CSV file. Please check the format.', 'error');
            }
        };
        reader.readAsText(file);
    }

    importStudentsFromCSV(csv) {
        const lines = csv.split('\n').filter(line => line.trim() !== '');
        if (lines.length < 2) return [];

        const header = lines[0].split(',').map(h => h.trim().toLowerCase().replace(/\s/g, ''));
        const nameIndex = header.indexOf('name');
        const idIndex = header.indexOf('studentid');
        const deptIndex = header.indexOf('department');
        const sectionIndex = header.indexOf('section');
        const classIndex = header.indexOf('class');
        const emailIndex = header.indexOf('email');
        // Check for parentemail header instead of parentphonenumber
        const parentEmailIndex = header.indexOf('parentemail');

        if (nameIndex === -1 || idIndex === -1 || deptIndex === -1 || sectionIndex === -1 || classIndex === -1) {
            this.showNotification('CSV missing required headers: Name, Student ID, Department, Section, Class.', 'error');
            return [];
        }

        const newStudents = [];
        const existingIds = new Set(this.students.map(s => s.studentid));

        for (let i = 1; i < lines.length; i++) {
            const data = lines[i].split(',');
            if (data.length <= Math.max(nameIndex, idIndex, deptIndex, classIndex)) continue;

            const studentId = data[idIndex].trim();

            if (studentId && !existingIds.has(studentId)) {
                const newStudent = {
                    studentid: studentId,
                    name: data[nameIndex].trim(),
                    department: data[deptIndex].trim(),
                    section: data[sectionIndex].trim(),
                    classname: data[classIndex].trim(),
                    email: emailIndex !== -1 ? data[emailIndex].trim() : '',
                    // Use parentemail
                    parentemail: parentEmailIndex !== -1 ? data[parentEmailIndex].trim() : '',
                };
                newStudents.push(newStudent);
                existingIds.add(studentId);
            }
        }
        return newStudents;
    }

    async processBulkUpload(newStudents) {
        let successCount = 0;
        let failCount = 0;

        for (const student of newStudents) {
            try {
                const response = await fetch('/api/students', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(student)
                });

                if (response.ok) {
                    successCount++;
                } else {
                    failCount++;
                }
            } catch (e) {
                failCount++;
            }
        }

        await this.loadStudents(true);
        this.updateDashboard();
        this.populateFilters();

        if (failCount > 0) {
            this.showNotification(`${successCount} students imported successfully. ${failCount} failed to import.`, 'info');
        } else {
            this.showNotification(`${successCount} student(s) imported successfully from CSV!`, 'success');
        }
    }


    // --- Weekly Leaderboard ---

    loadLeaderboard() {
        const container = document.getElementById('leaderboardList');
        // NEW: Apply filters
        const deptFilter = document.getElementById('leaderboardDeptFilter')?.value || '';
        const sectionFilter = document.getElementById('leaderboardSectionFilter')?.value || '';

        const filteredStudents = this.students.filter(student => {
            const matchesDept = !deptFilter || student.department === deptFilter;
            const matchesSection = !sectionFilter || student.section === sectionFilter;
            return matchesDept && matchesSection;
        });

        const studentMetrics = filteredStudents.map(student => {
            const metrics = this.calculateAttendanceMetrics(student.id);
            return {
                name: student.name,
                id: student.studentid,
                department: student.department,
                section: student.section,
                percentage: metrics.percentage,
                total: metrics.total
            };
        }).filter(s => s.total > 0);

        studentMetrics.sort((a, b) => b.percentage - a.percentage);

        if (studentMetrics.length === 0) {
            container.innerHTML = `
                <div class="text-center py-16 text-gray-500">
                    <i class="fas fa-trophy text-6xl mb-4"></i>
                    <p class="text-xl">No attendance data recorded yet for the current filters.</p>
                </div>
            `;
            return;
        }

        const leaderboardHtml = studentMetrics.map((s, index) => {
            const rank = index + 1;
            let bgColor = 'bg-white hover:bg-gray-50';
            let rankColor = 'text-gray-700';
            let icon = 'fas fa-chevron-up text-indigo-400';

            if (rank === 1) {
                rankColor = 'text-yellow-600';
                bgColor = 'bg-yellow-50 hover:bg-yellow-100 border-l-4 border-yellow-600';
                icon = 'fas fa-crown text-yellow-500';
            } else if (rank === 2) {
                rankColor = 'text-gray-600';
                bgColor = 'bg-gray-100 hover:bg-gray-200 border-l-4 border-gray-500';
                icon = 'fas fa-medal text-gray-500';
            } else if (rank === 3) {
                rankColor = 'text-yellow-800';
                bgColor = 'bg-amber-100 hover:bg-amber-200 border-l-4 border-amber-600';
                icon = 'fas fa-medal text-amber-700';
            } else if (s.percentage < this.attendanceThreshold) {
                bgColor = 'bg-red-50 hover:bg-red-100';
                icon = 'fas fa-arrow-down text-red-500';
            }

            return `
                <div class="flex items-center justify-between p-4 ${bgColor} transition-colors duration-200 ${index > 0 ? 'border-t border-gray-200' : 'rounded-t-lg'}">
                    <div class="flex items-center space-x-4">
                        <div class="text-2xl font-extrabold w-10 text-center ${rankColor}">#${rank}</div>
                        <div>
                            <p class="text-lg font-semibold text-gray-900">${s.name}</p>
                            <p class="text-sm text-gray-600">${s.id} - ${s.department} (${s.section})</p>
                        </div>
                    </div>
                    <div class="text-right flex items-center space-x-4">
                        <i class="${icon} text-xl"></i>
                        <div>
                           <span class="text-3xl font-extrabold text-indigo-600">${s.percentage.toFixed(1)}%</span>
                           <p class="text-xs text-gray-500">(${s.total} classes)</p>
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        container.innerHTML = `<div class="divide-y divide-gray-200">${leaderboardHtml}</div>`;
    }

    // --- Data Persistence and Saving ---

    saveAttendance() {
        localStorage.setItem('attendance', JSON.stringify(this.attendance));
    }

    backupData() {
        // Added parentemail to backup student data
        const studentsForBackup = this.students.map(({ parent_phone, ...rest }) => ({
            ...rest,
            parentemail: rest.parentemail || '' // Ensure parentemail exists
        }));

        const data = {
            students: studentsForBackup,
            departments: this.departments,
            attendance: this.attendance,
            attendanceThreshold: this.attendanceThreshold
        };
        const dataStr = JSON.stringify(data, null, 2);
        const blob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `attendance_backup_${this.currentDate}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        this.showNotification('Data successfully downloaded as backup file.', 'success');
    }

    restoreData(input) {
        const file = input.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const restoredData = JSON.parse(e.target.result);
                if (restoredData.students && restoredData.departments && restoredData.attendance) {
                    // Migrate old parent_phone to new parentemail field on restore
                    this.students = restoredData.students.map(s => ({
                        ...s,
                        parentemail: s.parentemail || s.parent_phone || '' // Use new field, fall back to old if present
                    })).map(({ parent_phone, ...rest }) => rest); // Remove old field

                    this.departments = restoredData.departments;
                    this.attendance = restoredData.attendance;
                    this.attendanceThreshold = restoredData.attendanceThreshold || 75;

                    // Data is restored to local memory, subsequent operations will push to API
                    localStorage.setItem('attendance', JSON.stringify(this.attendance));
                    localStorage.setItem('attendanceThreshold', this.attendanceThreshold);

                    this.initAsync();
                    this.showNotification('Data successfully restored from backup file.', 'success');
                } else {
                    this.showNotification('Invalid backup file format.', 'error');
                }
            } catch (error) {
                this.showNotification('Error reading or parsing the file.', 'error');
            }
        };
        reader.readAsText(file);
    }

    clearAllData() {
        if (confirm('WARNING: Are you sure you want to delete ALL data (Students, Departments, Attendance)? This cannot be undone.')) {
            // Note: This only clears local data. You need separate API calls to clear the DB tables.
            localStorage.clear();
            this.students = [];
            this.departments = [];
            this.attendance = {};
            this.attendanceThreshold = 75;
            this.isLoggedIn = false; // Log out upon clearing all data
            this.initAsync();
            this.showNotification('All application data has been cleared (locally).', 'alert');
        }
    }

    // --- Department Management (API Integration) ---

    showAddDepartmentModal(department = null) {
        const modal = document.getElementById('addDepartmentModal');
        const form = document.getElementById('addDepartmentForm');
        const modalHeader = document.querySelector('#addDepartmentModal h2');
        form.reset();

        if (department) {
            modalHeader.textContent = 'Edit Department';
            form.dataset.editingCode = department.code;
            form.dataset.editingId = department.id;
            document.getElementById('departmentName').value = department.name;
            document.getElementById('departmentCode').value = department.code;
            document.getElementById('departmentHead').value = department.head || '';
        } else {
            modalHeader.textContent = 'Add New Department';
            delete form.dataset.editingCode;
            delete form.dataset.editingId;
        }
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }

    hideAddDepartmentModal() {
        document.getElementById('addDepartmentModal').classList.remove('flex');
        document.getElementById('addDepartmentModal').classList.add('hidden');
    }

    async addDepartment() {
        const name = document.getElementById('departmentName').value.trim();
        const code = document.getElementById('departmentCode').value.trim().toUpperCase();
        const head = document.getElementById('departmentHead').value.trim();
        const editingCode = document.getElementById('addDepartmentForm').dataset.editingCode;
        const editingId = document.getElementById('addDepartmentForm').dataset.editingId;

        if (!name || !code) {
            this.showNotification('Please fill in Department Name and Code.', 'error');
            return;
        }

        if (!editingCode && this.departments.some(dept => dept.code === code)) {
            this.showNotification('Department Code already exists', 'error');
            return;
        }

        // Use existing sections for update, default for new (UPDATED default sections)
        const defaultSections = ['A', 'B', 'C', 'D', 'E'];
        const existingDept = this.departments.find(d => d.id == editingId);
        const sections = existingDept && existingDept.sections ? existingDept.sections : defaultSections;

        const payload = { name, code, head, sections };

        let url = '/api/departments';
        let method = 'POST';
        let successMessage = 'Department added successfully';

        if (editingId) {
            url = `/api/departments/${editingId}`;
            method = 'PUT';
            successMessage = 'Department updated successfully';
        }

        try {
            const response = await fetch(url, {
                method: method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!response.ok) throw new Error('Server error occurred during department save.');

            this.showNotification(successMessage, 'success');

            await this.loadDepartments(true);
            this.hideAddDepartmentModal();
            this.populateFilters();
            this.populateCommonFilters(); // UPDATED
        } catch (error) {
            this.showNotification(`Error: ${error.message}`, 'error');
            console.error('Department API Error:', error);
        }
    }

    async loadDepartments(forceApiLoad = false) {
        const container = document.getElementById('departmentsList');
        if (forceApiLoad) {
            await this.loadInitialData();
        }

        if (this.departments.length === 0) {
            container.innerHTML = `<div class="col-span-full text-center py-16 text-gray-500">
                <i class="fas fa-building text-6xl mb-4"></i><p class="text-xl mb-4">No departments added yet</p>
                <button class="bg-indigo-600 text-white px-6 py-3 rounded-lg hover:bg-indigo-700 transition-colors" onclick="attendanceSystem.showAddDepartmentModal()">Add First Department</button>
            </div>`;
            return;
        }

        container.innerHTML = this.departments.map(dept => {
            const studentCount = this.students.filter(s => s.department === dept.code).length;
            return `<div class="bg-white rounded-lg shadow-lg p-6 hover:shadow-xl transition-all duration-300 border-l-4 border-indigo-600">
                <h3 class="text-xl font-bold text-gray-900">${dept.name} (${dept.code})</h3>
                <p class="text-gray-600">Head: ${dept.head || 'N/A'}</p>
                <div class="mt-4 pt-4 border-t border-gray-100">
                    <p class="text-lg font-semibold text-indigo-600">${studentCount} Students</p>
                </div>
                <div class="flex gap-2 mt-4">
                     <button class="p-2 text-gray-600 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors" onclick="attendanceSystem.showAddDepartmentModal(attendanceSystem.departments.find(d => d.id === ${dept.id}))">
                        <i class="fas fa-edit"></i> Edit
                    </button>
                    <button class="p-2 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded transition-colors" onclick="attendanceSystem.removeDepartment('${dept.id}')">
                        <i class="fas fa-trash"></i> Delete
                    </button>
                </div>
            </div>`;
        }).join('');
    }

    async removeDepartment(dbId) {
        if (confirm(`Are you sure you want to delete this department?`)) {
            try {
                const response = await fetch(`/api/departments/${dbId}`, {
                    method: 'DELETE'
                });

                if (!response.ok) throw new Error('Server error occurred during deletion.');

                this.showNotification(`Department deleted.`, 'info');
                await this.loadDepartments(true);
                this.populateFilters();
                this.populateCommonFilters(); // UPDATED
            } catch (error) {
                this.showNotification(`Error deleting department: ${error.message}`, 'error');
                console.error('Department Delete API Error:', error);
            }
        }
    }

    // UPDATED: Function to populate department and section options for the attendance, report, and leaderboard tabs
    populateCommonFilters() {
        // IDs for the filter elements in different tabs
        const filterElements = [
            { dept: 'attendanceDeptFilter', section: 'attendanceSectionFilter' },
            { dept: 'reportDeptFilter', section: 'reportSectionFilter' },
            { dept: 'leaderboardDeptFilter', section: 'leaderboardSectionFilter' }
        ];

        const allSections = new Set();
        this.departments.forEach(dept => {
            if (dept.sections) {
                let sections;
                try {
                    // Handle sections as array or JSON string
                    sections = Array.isArray(dept.sections) ? dept.sections : JSON.parse(dept.sections);
                } catch (e) {
                    sections = dept.sections.toString().split(',').map(s => s.trim());
                }
                sections.forEach(s => allSections.add(s));
            }
        });
        const sortedSections = [...allSections].sort();


        filterElements.forEach(ids => {
            const deptFilter = document.getElementById(ids.dept);
            const sectionFilter = document.getElementById(ids.section);

            if (deptFilter) {
                const selectedDept = deptFilter.value;
                // Populate Department Filter
                deptFilter.innerHTML = '<option value="">All Departments</option>';
                this.departments.forEach(dept => {
                    deptFilter.innerHTML += `<option value="${dept.code}">${dept.name} (${dept.code})</option>`;
                });
                deptFilter.value = selectedDept;
            }

            if (sectionFilter) {
                const selectedSection = sectionFilter.value;
                // Populate Section Filter
                sectionFilter.innerHTML = '<option value="">All Sections</option>';
                sortedSections.forEach(sec => {
                    sectionFilter.innerHTML += `<option value="${sec}">${sec}</option>`;
                });
                sectionFilter.value = selectedSection;
            }
        });
    }

    populateDepartmentOptions(selectElement) {
        selectElement.innerHTML = '<option value="">Select Department</option>';
        this.departments.forEach(dept => {
            const option = document.createElement('option');
            option.value = dept.code;
            option.textContent = dept.name;
            selectElement.appendChild(option);
        });
    }

    updateSectionOptions() {
        const deptSelect = document.getElementById('studentDepartment');
        const sectionSelect = document.getElementById('studentSection');
        const selectedDeptCode = deptSelect.value;

        sectionSelect.innerHTML = '<option value="">Select Section</option>';

        if (selectedDeptCode) {
            const department = this.departments.find(d => d.code === selectedDeptCode);
            if (department && department.sections) {
                // Ensure sections is treated as an array, as it might be a JSON string from legacy/storage
                let sections;
                try {
                    sections = Array.isArray(department.sections) ? department.sections : JSON.parse(department.sections);
                } catch (e) {
                    sections = department.sections.toString().split(',').map(s => s.trim());
                }

                sections.forEach(section => {
                    const option = document.createElement('option');
                    option.value = section;
                    option.textContent = section;
                    sectionSelect.appendChild(option);
                });
            }
        }
    }

    populateFilters() {
        const deptFilter = document.getElementById('departmentFilter');
        const classFilter = document.getElementById('classFilter');

        const selectedDept = deptFilter.value;
        deptFilter.innerHTML = '<option value="">All Departments</option>';
        this.departments.forEach(dept => {
            deptFilter.innerHTML += `<option value="${dept.code}">${dept.name} (${dept.code})</option>`;
        });
        deptFilter.value = selectedDept;

        const classes = [...new Set(this.students.map(s => s.classname))].sort();
        const selectedClass = classFilter.value;
        classFilter.innerHTML = '<option value="">All Classes</option>';
        classes.forEach(cls => {
            classFilter.innerHTML += `<option value="${cls}">${cls}</option>`;
        });
        classFilter.value = selectedClass;
    }

    // --- Attendance and Reporting (Local Attendance, API Report) ---

    loadAttendanceForDate() {
        const date = document.getElementById('attendanceDate').value;
        const deptFilter = document.getElementById('attendanceDeptFilter').value; // Filter 1
        const sectionFilter = document.getElementById('attendanceSectionFilter').value; // Filter 2
        const container = document.getElementById('attendanceList');

        if (this.students.length === 0) {
            container.innerHTML = `<div class="text-center py-16 text-gray-500">
                <i class="fas fa-clipboard-list text-6xl mb-4"></i>
                <p class="text-xl">No students available for attendance</p>
                <p class="text-sm">Please add students first in the Students tab.</p>
            </div>`;
            return;
        }

        const filteredStudents = this.students.filter(student => {
            const matchesDept = !deptFilter || student.department === deptFilter;
            const matchesSection = !sectionFilter || student.section === sectionFilter;
            return matchesDept && matchesSection;
        });

        if (filteredStudents.length === 0) {
            container.innerHTML = `<div class="text-center py-16 text-gray-500">
                <i class="fas fa-filter text-6xl mb-4"></i>
                <p class="text-xl">No students match the current filters (Dept: ${deptFilter || 'All'}, Section: ${sectionFilter || 'All'}).</p>
            </div>`;
            return;
        }

        const studentsForDate = this.attendance[date] || {};

        const tableHtml = `
            <table class="min-w-full divide-y divide-gray-200">
                <thead class="bg-gray-50">
                    <tr>
                        <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Student Name (ID)</th>
                        <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Department/Section</th>
                        <th class="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Attendance Status</th>
                    </tr>
                </thead>
                <tbody class="bg-white divide-y divide-gray-200">
                    ${filteredStudents.map(student => {
            const dbId = student.id;
            const status = studentsForDate[dbId] || 'A';
            const isPresent = status === 'P';
            const buttonClass = isPresent ? 'bg-green-500 hover:bg-green-600' : 'bg-red-500 hover:bg-red-600';
            const buttonText = isPresent ? 'Present' : 'Absent';

            return `
                            <tr>
                                <td class="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                                    ${student.name}
                                    <span class="text-gray-500 text-xs block">${student.studentid}</span>
                                </td>
                                <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                    ${student.department} (${student.section})
                                </td>
                                <td class="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                                    <button
                                        class="attendance-toggle-btn px-4 py-2 rounded-full text-white transition-colors ${buttonClass}"
                                        data-student-id="${dbId}"
                                        data-status="${status}"
                                        onclick="attendanceSystem.toggleAttendance(this, '${dbId}')"
                                    >
                                        ${buttonText}
                                    </button>
                                </td>
                            </tr>
                        `;
        }).join('')}
                </tbody>
            </table>
        `;

        container.innerHTML = tableHtml;
    }

    toggleAttendance(button, studentId) {
        let currentStatus = button.dataset.status;
        let newStatus = currentStatus === 'P' ? 'A' : 'P';
        let newText = newStatus === 'P' ? 'Present' : 'Absent';
        let newClass = newStatus === 'P' ? 'bg-green-500 hover:bg-green-600' : 'bg-red-500 hover:bg-red-600';

        button.dataset.status = newStatus;
        button.textContent = newText;
        button.className = `attendance-toggle-btn px-4 py-2 rounded-full text-white transition-colors ${newClass}`;

        const date = document.getElementById('attendanceDate').value;
        if (!this.attendance[date]) this.attendance[date] = {};
        this.attendance[date][studentId] = newStatus;
    }

    markAll(status) {
        const date = document.getElementById('attendanceDate').value;
        if (!this.attendance[date]) this.attendance[date] = {};

        // Only mark students shown by the current filters
        const deptFilter = document.getElementById('attendanceDeptFilter').value;
        const sectionFilter = document.getElementById('attendanceSectionFilter').value;

        const studentsToMark = this.students.filter(student => {
            const matchesDept = !deptFilter || student.department === deptFilter;
            const matchesSection = !sectionFilter || student.section === sectionFilter;
            return matchesDept && matchesSection;
        });

        if (studentsToMark.length === 0) {
            this.showNotification('No students match the current filters to mark.', 'error');
            return;
        }

        studentsToMark.forEach(student => {
            this.attendance[date][student.id] = status;
        });

        this.loadAttendanceForDate();
        this.showNotification(`${studentsToMark.length} students marked ${status === 'P' ? 'Present' : 'Absent'} for ${date}. Don't forget to Save!`, 'info');
    }

    markAllPresent() {
        this.markAll('P');
    }

    markAllAbsent() {
        this.markAll('A');
    }

    async saveAttendanceWithNotification() {
        const date = document.getElementById('attendanceDate').value;
        const todayAttendance = this.attendance[date] || {};

        const attendanceRecords = [];
        for (const [dbId, status] of Object.entries(todayAttendance)) {
            // Must use '==' for comparison
            const student = this.students.find(s => s.id == dbId);
            if (student) {
                attendanceRecords.push({
                    studentid: student.studentid,
                    date: date,
                    status: status
                });
            }
        }

        if (attendanceRecords.length === 0) {
            this.showNotification('No attendance marked to save.', 'info');
            return;
        }

        try {
            const response = await fetch('/api/attendance', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ records: attendanceRecords })
            });

            if (!response.ok) throw new Error('Server failed to save attendance.');

            this.saveAttendance();
            this.updateDashboard();
            this.showNotification('Attendance successfully saved to the database!', 'success');
        } catch (error) {
            this.showNotification(`Error saving attendance: ${error.message}`, 'error');
            console.error('Attendance Save API Error:', error);
        }
    }

    async generateReport() {
        const start = document.getElementById('reportStartDate').value;
        const end = document.getElementById('reportEndDate').value;
        // NEW: Get filters
        const deptFilter = document.getElementById('reportDeptFilter')?.value || '';
        const sectionFilter = document.getElementById('reportSectionFilter')?.value || '';
        const container = document.getElementById('reportResults');

        container.innerHTML = `<div class="text-center py-16 text-gray-500 animate-pulse-slow">
            <i class="fas fa-spinner fa-spin text-6xl mb-4"></i>
            <p class="text-xl">Generating report from database...</p>
        </div>`;

        try {
            const response = await fetch(`/api/report?startDate=${start}&endDate=${end}`);

            if (!response.ok) throw new Error('Server failed to generate report.');

            const reportData = await response.json();

            // NEW: Client-side filtering of report data based on department and section
            const filteredReportData = reportData.filter(data => {
                const student = this.students.find(s => s.studentid === data.studentid);
                if (!student) return false;

                const matchesDept = !deptFilter || student.department === deptFilter;
                const matchesSection = !sectionFilter || student.section === sectionFilter;
                return matchesDept && matchesSection;
            });

            if (filteredReportData.length === 0) {
                container.innerHTML = `<div class="text-center py-16 text-gray-500">
                    <i class="fas fa-chart-bar text-6xl mb-4"></i>
                    <p class="text-xl">No attendance records found for the selected date range and filters.</p>
                </div>`;
                return;
            }

            const detailedReport = filteredReportData.map(data => {
                const student = this.students.find(s => s.studentid === data.studentid);
                const total = data.total;
                const presents = data.presents;
                const percentage = total > 0 ? (presents / total) * 100 : 0;

                return {
                    name: student ? student.name : `Student ID ${data.studentid}`,
                    id: data.studentid,
                    total: total,
                    presents: presents,
                    percentage: percentage
                };
            }).sort((a, b) => b.percentage - a.percentage);


            const tableHtml = `
                <h3 class="text-2xl font-bold mb-4">Attendance Report: ${start} to ${end}</h3>
                <table class="min-w-full divide-y divide-gray-200">
                    <thead class="bg-gray-50">
                        <tr>
                            <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Rank</th>
                            <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Student Name (ID)</th>
                            <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Present Count</th>
                            <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total Classes</th>
                            <th class="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Attendance %</th>
                        </tr>
                    </thead>
                    <tbody class="bg-white divide-y divide-gray-200">
                        ${detailedReport.map((data, index) => {
                const statusColor = data.percentage >= this.attendanceThreshold ? 'text-green-600 font-bold' : 'text-red-600 font-bold';
                return `
                                <tr>
                                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900">${index + 1}</td>
                                    <td class="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">${data.name} <span class="text-gray-500 text-xs block">${data.id}</span></td>
                                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">${data.presents}</td>
                                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">${data.total}</td>
                                    <td class="px-6 py-4 whitespace-nowrap text-right text-sm ${statusColor}">${data.percentage.toFixed(1)}%</td>
                                </tr>
                            `;
            }).join('')}
                    </tbody>
                </table>
            `;

            container.innerHTML = tableHtml;

        } catch (error) {
            container.innerHTML = `<div class="text-center py-16 text-red-500">
                <i class="fas fa-exclamation-triangle text-6xl mb-4"></i>
                <p class="text-xl">Error generating report. Is the backend server running?</p>
                <p class="text-sm text-gray-500">${error.message}</p>
            </div>`;
            console.error('Report API Error:', error);
        }
    }

    // Notification Helper
    showNotification(message, type = 'info', duration = 5000) {
        const container = document.getElementById('notifications');
        const notification = document.createElement('div');

        let bgColor, icon;
        switch (type) {
            case 'success':
                bgColor = 'bg-green-600';
                icon = 'fa-check-circle';
                break;
            case 'error':
                bgColor = 'bg-red-600';
                icon = 'fa-exclamation-circle';
                break;
            case 'alert':
                bgColor = 'bg-red-800';
                icon = 'fa-bell';
                duration = 15000;
                break;
            case 'info':
            default:
                bgColor = 'bg-blue-600';
                icon = 'fa-info-circle';
                break;
        }

        const htmlContent = message.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');

        notification.className = `p-4 rounded-lg shadow-xl text-white ${bgColor} transition-all duration-300 transform translate-x-full opacity-0 flex items-start space-x-3`;
        notification.innerHTML = `
            <i class="fas ${icon} text-xl flex-shrink-0 mt-1"></i>
            <div class="flex-grow text-sm">
                ${htmlContent}
            </div>
            <button onclick="this.parentElement.remove()" class="ml-4 text-white hover:text-gray-300">
                <i class="fas fa-times"></i>
            </button>
        `;

        container.appendChild(notification);

        setTimeout(() => {
            notification.style.transform = 'translate-x-0';
            notification.style.opacity = '1';
        }, 50);

        setTimeout(() => {
            notification.style.transform = 'translateX(100%)';
            notification.style.opacity = '0';
            setTimeout(() => {
                if (notification.parentElement) {
                    notification.remove();
                }
            }, 300);
        }, duration);
    }
}

let attendanceSystem;
document.addEventListener('DOMContentLoaded', function () {
    attendanceSystem = new AttendanceSystem();
});
if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker
            .register("service-worker.js")
            .then(reg => console.log("✅ Service Worker registered"))
            .catch(err => console.log("❌ Service Worker failed:", err));
    });
}