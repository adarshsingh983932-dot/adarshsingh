
/* ==========================================
   SMART EXPENSE TRACKER
   Complete JavaScript
========================================== */


/* ==========================================
   1. SELECT HTML ELEMENTS
========================================== */

const balanceElement = document.getElementById("balance");
const incomeElement = document.getElementById("income");
const expenseElement = document.getElementById("expense");
const countElement = document.getElementById("transaction-count");

const transactionList = document.getElementById("transaction-list");
const emptyMessage = document.getElementById("empty-message");

const form = document.getElementById("transaction-form");

const titleInput = document.getElementById("title");
const amountInput = document.getElementById("amount");
const typeInput = document.getElementById("type");
const categoryInput = document.getElementById("category");
const dateInput = document.getElementById("date");
const noteInput = document.getElementById("note");

const searchInput = document.getElementById("search");
const typeFilter = document.getElementById("type-filter");
const categoryFilter = document.getElementById("category-filter");

const themeToggle = document.getElementById("theme-toggle");
const exportButton = document.getElementById("export-btn");
const clearDataButton = document.getElementById("clear-data-btn");
const headerAddButton = document.getElementById("header-add-btn");
const menuToggle = document.getElementById("menu-toggle");
const sidebar = document.getElementById("sidebar");
const profileNameInput = document.querySelector(".profile-name-input");
const profileDisplayName = document.getElementById("profile-display-name");

// Profile photo upload and square crop editor.
const profilePhotoInput = document.getElementById("profile-photo-input");
const profileAvatar = document.getElementById("profile-avatar");
const cropModal = document.getElementById("crop-modal");
const cropFrame = document.getElementById("crop-frame");
const cropImage = document.getElementById("crop-image");
const cropZoom = document.getElementById("crop-zoom");
let cropOffsetX = 0;
let cropOffsetY = 0;
let cropBaseWidth = 0;
let cropBaseHeight = 0;
let cropPointer = null;
let cropStartX = 0;
let cropStartY = 0;
let cropStartOffsetX = 0;
let cropStartOffsetY = 0;

function positionCropImage() {
    const scale = Number(cropZoom.value);
    const width = cropBaseWidth * scale;
    const height = cropBaseHeight * scale;
    cropOffsetX = Math.min(0, Math.max(cropFrame.clientWidth - width, cropOffsetX));
    cropOffsetY = Math.min(0, Math.max(cropFrame.clientHeight - height, cropOffsetY));
    cropImage.style.width = `${width}px`;
    cropImage.style.height = `${height}px`;
    cropImage.style.left = `${cropOffsetX}px`;
    cropImage.style.top = `${cropOffsetY}px`;
}

profilePhotoInput.addEventListener("change", function () {
    const photo = profilePhotoInput.files[0];
    if (!photo) return;
    if (!photo.type.startsWith("image/")) {
        alert("Kripya image file select karein.");
        profilePhotoInput.value = "";
        return;
    }

    const reader = new FileReader();
    reader.addEventListener("load", function () {
        cropImage.onload = function () {
            // Reveal the crop frame first so it has a measurable size.
            cropModal.hidden = false;
            const frameSize = cropFrame.clientWidth;
            const coverScale = Math.max(frameSize / cropImage.naturalWidth, frameSize / cropImage.naturalHeight);
            cropBaseWidth = cropImage.naturalWidth * coverScale;
            cropBaseHeight = cropImage.naturalHeight * coverScale;
            cropOffsetX = (frameSize - cropBaseWidth) / 2;
            cropOffsetY = (frameSize - cropBaseHeight) / 2;
            cropZoom.value = "1";
            positionCropImage();
            cropModal.hidden = false;
        };
        cropImage.src = reader.result;
    });
    reader.readAsDataURL(photo);
});

cropZoom.addEventListener("input", positionCropImage);
cropFrame.addEventListener("pointerdown", function (event) {
    cropPointer = event.pointerId;
    cropFrame.setPointerCapture(cropPointer);
    cropStartX = event.clientX;
    cropStartY = event.clientY;
    cropStartOffsetX = cropOffsetX;
    cropStartOffsetY = cropOffsetY;
});
cropFrame.addEventListener("pointermove", function (event) {
    if (cropPointer !== event.pointerId) return;
    cropOffsetX = cropStartOffsetX + event.clientX - cropStartX;
    cropOffsetY = cropStartOffsetY + event.clientY - cropStartY;
    positionCropImage();
});
cropFrame.addEventListener("pointerup", function () { cropPointer = null; });
cropFrame.addEventListener("pointercancel", function () { cropPointer = null; });
document.getElementById("crop-cancel").addEventListener("click", function () {
    cropModal.hidden = true;
    profilePhotoInput.value = "";
});
document.getElementById("crop-save").addEventListener("click", function () {
    const scale = Number(cropZoom.value);
    const renderedWidth = cropBaseWidth * scale;
    const renderedHeight = cropBaseHeight * scale;
    const sourceX = Math.max(0, -cropOffsetX / renderedWidth * cropImage.naturalWidth);
    const sourceY = Math.max(0, -cropOffsetY / renderedHeight * cropImage.naturalHeight);
    const sourceWidth = cropFrame.clientWidth / renderedWidth * cropImage.naturalWidth;
    const sourceHeight = cropFrame.clientHeight / renderedHeight * cropImage.naturalHeight;
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    canvas.getContext("2d").drawImage(cropImage, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height);
    const image = document.createElement("img");
    image.src = canvas.toDataURL("image/jpeg", 0.9);
    image.alt = "Uploaded profile photo";
    profileAvatar.replaceChildren(image);
    cropModal.hidden = true;
    profilePhotoInput.value = "";
});

// Currently editing transaction ID
let editingTransactionId = null;

// Form buttons
const saveButton = document.getElementById("save-btn");
const cancelEditButton = document.getElementById("cancel-edit-btn");

/* ==========================================
   2. LOAD SAVED DATA
========================================== */

function loadTransactions() {

    try {

        const savedData = localStorage.getItem("expenseTransactions");

        if (!savedData) {
            return [];
        }

        const parsedData = JSON.parse(savedData);

        return Array.isArray(parsedData)
            ? parsedData.filter(function (item) {
                return item && typeof item === "object";
            }).map(function (item, index) {
                return {
                    id: String(item.id || (Date.now() + index)),
                    title: String(item.title || "Untitled transaction"),
                    amount: Number(item.amount) || 0,
                    type: String(item.type || "expense").toLowerCase(),
                    category: String(item.category || "Other"),
                    date: String(item.date || ""),
                    note: String(item.note || "")
                };
            })
            : [];

    } catch (error) {

        console.error("Unable to load transactions:", error);

        return [];

    }

}

let transactions = loadTransactions();

/* ==========================================
   3. DATE FUNCTIONS
========================================== */

function getTodayDate() {

    const now = new Date();

    const year = now.getFullYear();

    const month = String(now.getMonth() + 1).padStart(2, "0");

    const day = String(now.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;

}


function formatDate(dateString) {

    if (!dateString) {
        return "-";
    }

    const date = new Date(dateString + "T00:00:00");

    return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });

}


dateInput.value = getTodayDate();


document.getElementById("today-date").textContent =
    new Date().toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric"
    });


/* ==========================================
   4. MONEY FORMAT
========================================== */

function formatMoney(amount) {

    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2
    }).format(amount);

}


/* ==========================================
   5. SAVE DATA TO LOCAL STORAGE
========================================== */

function saveData() {

    try {

        localStorage.setItem(
            "expenseTransactions",
            JSON.stringify(transactions)
        );

    } catch (error) {

        alert("Unable to save data in browser storage.");

        console.error(error);

    }

}


/* ==========================================
   6. ADD NEW TRANSACTION
========================================== */

form.addEventListener("submit", function (event) {

    event.preventDefault();

    const title = titleInput.value.trim();

    const amount = Number(amountInput.value);

    const type = typeInput.value;

    const category = categoryInput.value;

    const date = dateInput.value;

    const note = noteInput.value.trim();


    // Validation

    if (title.length === 0) {

        alert("Please enter transaction name.");

        return;

    }


    if (!Number.isFinite(amount) || amount <= 0) {

        alert("Please enter a valid amount.");

        return;

    }


    if (!date) {

        alert("Please select transaction date.");

        return;

    }


    const transactionData = { title, amount, type, category, date, note };

    if (editingTransactionId) {
        transactions = transactions.map(function (transaction) {
            return String(transaction.id) === editingTransactionId
                ? { ...transaction, ...transactionData }
                : transaction;
        });
        editingTransactionId = null;
        saveButton.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Save Transaction';
        cancelEditButton.hidden = true;
    } else {
        transactions.unshift({ id: Date.now().toString(), ...transactionData });
    }


    // Save data

    saveData();


    // Reset form

    form.reset();

    dateInput.value = getTodayDate();


    // Update dashboard

    renderDashboard();


    // Success message

    alert("Transaction saved successfully!");

});


/* ==========================================
   7. CALCULATE DASHBOARD
========================================== */

function calculateTotals() {

    let totalIncome = 0;

    let totalExpense = 0;


    transactions.forEach(function (transaction) {

        const amount = Number(transaction.amount) || 0;

        if (transaction.type === "income") {

            totalIncome += amount;

        } else if (transaction.type === "expense") {

            totalExpense += amount;

        }

    });


    const balance = totalIncome - totalExpense;


    return {

        totalIncome: totalIncome,

        totalExpense: totalExpense,

        balance: balance,

        count: transactions.length

    };

}


/* ==========================================
   8. UPDATE DASHBOARD CARDS
========================================== */

function updateCards() {

    const totals = calculateTotals();


    balanceElement.textContent = formatMoney(totals.balance);

    incomeElement.textContent = formatMoney(totals.totalIncome);

    expenseElement.textContent = formatMoney(totals.totalExpense);

    countElement.textContent = totals.count;


    // Negative balance styling

    if (totals.balance < 0) {

        balanceElement.style.color = "#dc2626";

    } else {

        balanceElement.style.color = "";

    }

}


/* ==========================================
   9. SEARCH AND FILTER
========================================== */

function getFilteredTransactions() {

    const searchText = searchInput.value.trim().toLowerCase();

    const selectedType = typeFilter.value;

    const selectedCategory = categoryFilter.value;


    return transactions.filter(function (transaction) {

        const title = (transaction.title || "").toLowerCase();

        const category = (transaction.category || "").toLowerCase();

        const note = (transaction.note || "").toLowerCase();


        const matchesSearch =

            title.includes(searchText) ||

            category.includes(searchText) ||

            note.includes(searchText);


        const transactionType = String(transaction.type || "expense").toLowerCase();
        const matchesType = selectedType === "all" || transactionType === selectedType;


        const matchesCategory =

            selectedCategory === "all" ||

            (transaction.category || "Other").toLowerCase() === selectedCategory.toLowerCase();


        return matchesSearch && matchesType && matchesCategory;

    });

}


/* ==========================================
   10. DISPLAY TRANSACTIONS
========================================== */

function renderTransactions() {

    transactionList.innerHTML = "";


    const filteredTransactions = getFilteredTransactions();


    if (filteredTransactions.length === 0) {

        emptyMessage.style.display = "block";

    } else {

        emptyMessage.style.display = "none";

    }


    filteredTransactions.forEach(function (transaction) {

        const row = document.createElement("tr");


        // Name

        const titleCell = document.createElement("td");

        const titleDiv = document.createElement("div");

        titleDiv.className = "transaction-title";

        titleDiv.textContent = transaction.title;


        if (transaction.note) {

            const noteDiv = document.createElement("div");

            noteDiv.className = "transaction-note";

            noteDiv.textContent = transaction.note;

            titleCell.appendChild(noteDiv);

        }

        titleCell.prepend(titleDiv);


        // Category

        const categoryCell = document.createElement("td");

        categoryCell.textContent = transaction.category;


        // Date

        const dateCell = document.createElement("td");

        dateCell.textContent = formatDate(transaction.date);


        // Type

        const typeCell = document.createElement("td");

        const badge = document.createElement("span");

        badge.className = "type-badge";


        if (String(transaction.type).toLowerCase() === "income") {

            badge.classList.add("income-badge");

            badge.textContent = "Income";

        } else {

            badge.classList.add("expense-badge");

            badge.textContent = "Expense";

        }


        typeCell.appendChild(badge);


        // Amount

        const amountCell = document.createElement("td");

        const amount = Number(transaction.amount) || 0;


        if (String(transaction.type).toLowerCase() === "income") {

            amountCell.textContent = "+ " + formatMoney(amount);

            amountCell.className = "income-amount";

        } else {

            amountCell.textContent = "- " + formatMoney(amount);

            amountCell.className = "expense-amount";

        }


        // Delete

        const actionCell = document.createElement("td");

        const editButton = document.createElement("button");
        editButton.className = "edit-btn";
        editButton.type = "button";
        editButton.innerHTML = '<i class="fa-solid fa-pen"></i> Edit';
        editButton.addEventListener("click", function () {
            startEditingTransaction(transaction);
        });

        const deleteButton = document.createElement("button");

        deleteButton.className = "delete-btn";

        deleteButton.innerHTML =
            '<i class="fa-solid fa-trash"></i> Delete';


        deleteButton.addEventListener("click", function () {

            deleteTransaction(transaction.id);

        });


        actionCell.append(editButton, deleteButton);


        // Append cells

        row.appendChild(titleCell);

        row.appendChild(categoryCell);

        row.appendChild(dateCell);

        row.appendChild(typeCell);

        row.appendChild(amountCell);

        row.appendChild(actionCell);


        transactionList.appendChild(row);

    });

}

function startEditingTransaction(transaction) {
    editingTransactionId = String(transaction.id);
    titleInput.value = transaction.title;
    amountInput.value = transaction.amount;
    typeInput.value = String(transaction.type).toLowerCase();
    categoryInput.value = transaction.category;
    dateInput.value = transaction.date;
    noteInput.value = transaction.note || "";
    saveButton.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Update Transaction';
    cancelEditButton.hidden = false;
    document.getElementById("add-transaction").scrollIntoView({ behavior: "smooth" });
    titleInput.focus({ preventScroll: true });
}

cancelEditButton.addEventListener("click", function () {
    editingTransactionId = null;
    form.reset();
    dateInput.value = getTodayDate();
    saveButton.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Save Transaction';
    cancelEditButton.hidden = true;
});


/* ==========================================
   11. DELETE TRANSACTION
========================================== */

function deleteTransaction(id) {

    const confirmation = confirm(
        "Are you sure you want to delete this transaction?"
    );


    if (!confirmation) {
        return;
    }


    transactions = transactions.filter(function (transaction) {

        return String(transaction.id) !== String(id);

    });


    saveData();

    renderDashboard();

}


/* ==========================================
   12. MONTHLY CHART
========================================== */

function getLastSixMonths() {

    const months = [];

    const currentDate = new Date();


    for (let i = 5; i >= 0; i--) {

        const date = new Date(
            currentDate.getFullYear(),
            currentDate.getMonth() - i,
            1
        );


        months.push({

            key:
                date.getFullYear() + "-" +
                String(date.getMonth() + 1).padStart(2, "0"),

            label: date.toLocaleDateString("en-IN", {
                month: "short",
                year: "2-digit"
            })

        });

    }


    return months;

}


function renderMonthlyChart() {
    const months = getLastSixMonths();
    const chart = document.getElementById("monthlyChart");
    const totals = months.map(function (month) {
        return transactions.reduce(function (sum, transaction) {
            if (!transaction.date || !transaction.date.startsWith(month.key)) return sum;
            const amount = Number(transaction.amount) || 0;
            if (transaction.type === "income") sum.income += amount;
            if (transaction.type === "expense") sum.expense += amount;
            return sum;
        }, { income: 0, expense: 0 });
    });
    const maxAmount = Math.max(0, ...totals.map(function (item) {
        return Math.max(item.income, item.expense);
    }));

    chart.replaceChildren();
    months.forEach(function (month, index) {
        const row = document.createElement("div");
        row.className = "monthly-chart-row";

        const label = document.createElement("span");
        label.className = "monthly-chart-month";
        label.textContent = month.label;

        const bars = document.createElement("div");
        bars.className = "monthly-chart-bars";
        [
            { name: "Income", value: totals[index].income, className: "income-bar" },
            { name: "Expenses", value: totals[index].expense, className: "expense-bar" }
        ].forEach(function (item) {
            const line = document.createElement("div");
            line.className = "monthly-chart-line";
            const bar = document.createElement("span");
            bar.className = "monthly-chart-bar " + item.className;
            bar.style.width = (maxAmount ? Math.max(item.value ? 2 : 0, item.value / maxAmount * 100) : 0) + "%";
            bar.title = item.name + ": " + formatMoney(item.value);
            const value = document.createElement("span");
            value.className = "monthly-chart-value";
            value.textContent = formatMoney(item.value);
            line.append(bar, value);
            bars.appendChild(line);
        });
        row.append(label, bars);
        chart.appendChild(row);
    });
}


/* ==========================================
   13. CATEGORY CHART
========================================== */

function renderCategoryChart() {
    const chart = document.getElementById("categoryChart");
    const categoryTotals = new Map();

    transactions.forEach(function (transaction) {
        if (transaction.type !== "expense") return;
        const category = String(transaction.category || "Other").trim() || "Other";
        const amount = Number(transaction.amount) || 0;
        categoryTotals.set(category, (categoryTotals.get(category) || 0) + amount);
    });

    const entries = Array.from(categoryTotals.entries())
        .sort(function (a, b) { return b[1] - a[1]; });
    const largestTotal = entries.length ? entries[0][1] : 0;
    chart.replaceChildren();

    if (!entries.length) {
        const empty = document.createElement("p");
        empty.className = "category-chart-empty";
        empty.textContent = "No expenses yet. Add a transaction with type Expense to see categories here.";
        chart.appendChild(empty);
        return;
    }

    entries.forEach(function (entry) {
        const row = document.createElement("div");
        row.className = "category-chart-row";

        const heading = document.createElement("div");
        heading.className = "category-chart-heading";
        const name = document.createElement("span");
        name.className = "category-chart-name";
        name.textContent = entry[0];
        const amount = document.createElement("span");
        amount.className = "category-chart-amount";
        amount.textContent = formatMoney(entry[1]);
        heading.append(name, amount);

        const track = document.createElement("div");
        track.className = "category-chart-track";
        const bar = document.createElement("span");
        bar.className = "category-chart-bar";
        bar.style.width = (largestTotal ? Math.max(2, entry[1] / largestTotal * 100) : 0) + "%";
        track.appendChild(bar);

        row.append(heading, track);
        chart.appendChild(row);
    });
}


/* ==========================================
   14. RENDER EVERYTHING
========================================== */

function renderDashboard() {

    updateCards();

    renderTransactions();

    renderMonthlyChart();

    renderCategoryChart();

}


/* ==========================================
   15. SEARCH EVENTS
========================================== */

searchInput.addEventListener("input", function () {

    renderTransactions();

});


typeFilter.addEventListener("change", function () {

    renderTransactions();

});


categoryFilter.addEventListener("change", function () {

    renderTransactions();

});


/* ==========================================
   16. HEADER ADD BUTTON
========================================== */

headerAddButton.addEventListener("click", function () {

    document.getElementById("add-transaction").scrollIntoView({

        behavior: "smooth"

    });


    titleInput.focus();

});


/* ==========================================
   17. DARK MODE
========================================== */

function applyTheme(theme) {

    document.body.classList.toggle("dark", theme === "dark");


    if (theme === "dark") {

        themeToggle.innerHTML =
            '<i class="fa-solid fa-sun"></i>';

    } else {

        themeToggle.innerHTML =
            '<i class="fa-solid fa-moon"></i>';

    }


    try {
        localStorage.setItem("expenseTheme", theme);
    } catch (error) {
        console.warn("Theme preference could not be saved.", error);
    }

}


let savedTheme = "light";
try {
    savedTheme = localStorage.getItem("expenseTheme") || "light";
} catch (error) {
    console.warn("Theme preference could not be loaded.", error);
}

applyTheme(savedTheme);


themeToggle.addEventListener("click", function () {

    const currentTheme = document.body.classList.contains("dark")
        ? "dark"
        : "light";


    const newTheme = currentTheme === "dark"
        ? "light"
        : "dark";


    applyTheme(newTheme);

});

if (window.matchMedia("(max-width: 750px)").matches) {
    sidebar.classList.add("collapsed");
    menuToggle.setAttribute("aria-expanded", "false");
}

menuToggle.addEventListener("click", function () {
    const isCollapsed = sidebar.classList.toggle("collapsed");
    menuToggle.setAttribute("aria-expanded", String(!isCollapsed));
});

try {
    profileNameInput.value = localStorage.getItem("expenseProfileName") || "";
} catch (error) {
    console.warn("Profile name could not be loaded.", error);
}
profileDisplayName.textContent = profileNameInput.value.trim() || "Username";
profileNameInput.addEventListener("input", function () {
    profileDisplayName.textContent = profileNameInput.value.trim() || "Username";
    try {
        localStorage.setItem("expenseProfileName", profileNameInput.value.trim());
    } catch (error) {
        console.warn("Profile name could not be saved.", error);
    }
});


/* ==========================================
   18. CSV EXPORT
========================================== */

function exportCSV() {

    if (transactions.length === 0) {

        alert("No transactions available to export.");

        return;

    }


    const headers = [

        "Transaction Name",

        "Amount",

        "Type",

        "Category",

        "Date",

        "Note"

    ];


    const rows = transactions.map(function (transaction) {

        return [

            transaction.title,

            transaction.amount,

            transaction.type,

            transaction.category,

            transaction.date,

            transaction.note || ""

        ];

    });


    function escapeCSV(value) {

        const stringValue = String(value ?? "");

        return '"' + stringValue.replace(/"/g, '""') + '"';

    }


    const csvContent =

        [headers, ...rows]

            .map(function (row) {

                return row.map(escapeCSV).join(",");

            })

            .join("\n");


    const blob = new Blob(

        ["\uFEFF" + csvContent],

        { type: "text/csv;charset=utf-8;" }

    );


    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");


    link.href = url;

    link.download = "expense-transactions.csv";

    link.click();


    URL.revokeObjectURL(url);

}


exportButton.addEventListener("click", exportCSV);


/* ==========================================
   19. CLEAR ALL DATA
========================================== */

clearDataButton.addEventListener("click", function () {

    const confirmation = confirm(
        "This will delete ALL transactions. Continue?"
    );


    if (!confirmation) {
        return;
    }


    transactions = [];


    saveData();

    renderDashboard();


    alert("All transactions have been cleared.");

});


/* ==========================================
   20. SIDEBAR NAVIGATION ACTIVE STATE
========================================== */

const navigationLinks = document.querySelectorAll(".nav-link");


navigationLinks.forEach(function (link) {

    link.addEventListener("click", function () {

        navigationLinks.forEach(function (item) {

            item.classList.remove("active");

        });


        link.classList.add("active");

    });

});


/* ==========================================
   21. INITIALIZE APP
========================================== */

renderDashboard();


console.log("Smart Expense Tracker loaded successfully!");

