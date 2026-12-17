document.addEventListener("DOMContentLoaded", function () {

    const calculator =
        document.getElementById("normalization-calculator");

    if (!calculator) return;

    let fragmentData = [];
    let calculatedData = [];
    let uploadVersion = 0;

    const NORMALIZATION_TARGET = 1000000;


    // ==================================================
    // 1. HELPER FUNCTIONS
    // ==================================================

    function getElement(id) {
        return document.getElementById(id);
    }


    function formatNumber(value) {
        return Number(value).toLocaleString("en-US");
    }


    function formatPercent(value) {
        return value.toFixed(2) + "%";
    }


    function formatFactor(value) {
        return value.toFixed(9);
    }


    function setStatus(message, state) {

        const status = getElement("normalization-status");

        status.textContent = message;
        status.dataset.state = state;

    }


    function createElement(tag, className, text) {

        const element = document.createElement(tag);

        if (className) {
            element.className = className;
        }

        if (text !== undefined) {
            element.textContent = text;
        }

        return element;

    }


    // ==================================================
    // 2. GET EXPECTED SAMPLES
    // ==================================================

    function getExpectedSamples() {

        return getElement("sample-list").value
            .split(/\r?\n/)
            .map(sample => sample.trim())
            .filter(sample => sample !== "");

    }


    // ==================================================
    // 3. VALIDATE INDIVIDUAL COUNTS
    // ==================================================

    function parseCount(value, column, lineNumber) {

        const cleaned = value.trim();

        if (!/^\d+$/.test(cleaned)) {

            throw new Error(
                `Invalid ${column} value on line ${lineNumber}.`
            );

        }

        const count = Number(cleaned);

        if (!Number.isSafeInteger(count)) {

            throw new Error(
                `Count exceeds supported integer range on line ${lineNumber}.`
            );

        }

        return count;

    }


    // ==================================================
    // 4. PARSE TSV FILE
    // ==================================================

    function parseTSV(text) {

        const cleanedText = text
            .replace(/^\uFEFF/, "")
            .replace(/\r\n?/g, "\n");

        const lines = cleanedText.split("\n");

        if (!lines[0].trim()) {
            throw new Error("The uploaded file is empty.");
        }


        const headers = lines[0]
            .split("\t")
            .map(header => header.trim());

        const requiredHeaders = [
            "Sample",
            "Mouse_fragments",
            "Fly_fragments"
        ];


        if (new Set(headers).size !== headers.length) {

            throw new Error(
                "Duplicate column names detected."
            );

        }


        for (const header of requiredHeaders) {

            if (!headers.includes(header)) {

                throw new Error(
                    `Required column missing: ${header}`
                );

            }

        }


        const sampleIndex = headers.indexOf("Sample");
        const mouseIndex = headers.indexOf("Mouse_fragments");
        const flyIndex = headers.indexOf("Fly_fragments");

        const rows = [];
        const seenSamples = new Set();


        for (let i = 1; i < lines.length; i++) {

            if (!lines[i].trim()) continue;

            const columns = lines[i].split("\t");
            const lineNumber = i + 1;


            if (columns.length !== headers.length) {

                throw new Error(
                    `Incorrect number of columns on line ${lineNumber}.`
                );

            }


            const sample = columns[sampleIndex].trim();

            if (!sample) {

                throw new Error(
                    `Missing sample name on line ${lineNumber}.`
                );

            }


            if (seenSamples.has(sample)) {

                throw new Error(
                    `Duplicate sample detected: ${sample}`
                );

            }

            seenSamples.add(sample);


            const mouse = parseCount(
                columns[mouseIndex],
                "Mouse_fragments",
                lineNumber
            );

            const fly = parseCount(
                columns[flyIndex],
                "Fly_fragments",
                lineNumber
            );


            if (!Number.isSafeInteger(mouse + fly)) {

                throw new Error(
                    `Combined fragment count exceeds supported range on line ${lineNumber}.`
                );

            }


            rows.push({
                sample: sample,
                mouse: mouse,
                fly: fly
            });

        }


        if (rows.length === 0) {

            throw new Error(
                "The file does not contain any sample data."
            );

        }

        return rows;

    }


    // ==================================================
    // 5. VALIDATE DATASET
    // ==================================================

    function validateDataset(data) {

        const expectedSamples = getExpectedSamples();
        const expectedSet = new Set(expectedSamples);

        const uploadedSet = new Set(
            data.map(row => row.sample)
        );


        const missingSamples = [...expectedSet]
            .filter(sample => !uploadedSet.has(sample));

        const unexpectedSamples = data
            .filter(row => !expectedSet.has(row.sample))
            .map(row => row.sample);

        const matchedSamples = data
            .filter(row => expectedSet.has(row.sample));

        const zeroFlySamples = data
            .filter(row => row.fly === 0)
            .map(row => row.sample);

        const zeroMouseSamples = data
            .filter(row => row.mouse === 0)
            .map(row => row.sample);


        const errors = [];
        const warnings = [];


        if (expectedSamples.length === 0) {

            errors.push(
                "Enter your expected samples in Step 1."
            );

        }


        if (expectedSet.size !== expectedSamples.length) {

            errors.push(
                "Duplicate samples in project configuration."
            );

        }


        if (missingSamples.length > 0) {

            errors.push(
                "Missing samples: " +
                missingSamples.join(", ")
            );

        }


        if (unexpectedSamples.length > 0) {

            errors.push(
                "Unexpected samples: " +
                unexpectedSamples.join(", ")
            );

        }


        if (zeroFlySamples.length > 0) {

            errors.push(
                "Zero fly fragments: " +
                zeroFlySamples.join(", ")
            );

        }


        if (zeroMouseSamples.length > 0) {

            warnings.push(
                "Zero mouse fragments: " +
                zeroMouseSamples.join(", ")
            );

        }


        return {

            expectedSamples: expectedSamples,
            matchedSamples: matchedSamples,

            missingSamples: missingSamples,
            unexpectedSamples: unexpectedSamples,

            zeroFlySamples: zeroFlySamples,
            zeroMouseSamples: zeroMouseSamples,

            errors: errors,
            warnings: warnings,

            valid: errors.length === 0

        };

    }


    // ==================================================
    // 6. CALCULATE NORMALIZATION FACTORS
    // ==================================================

    function calculateNormalization(data) {

        return data.map(row => {

            const total = row.mouse + row.fly;

            const mousePercent =
                (row.mouse / total) * 100;

            const flyPercent =
                (row.fly / total) * 100;

            const normFactor =
                NORMALIZATION_TARGET / row.fly;


            return {

                ...row,

                total: total,

                mousePercent: mousePercent,

                flyPercent: flyPercent,

                normFactor: normFactor

            };

        });

    }


    // ==================================================
    // 7. SORT DATA
    // ==================================================

    function sortByProjectOrder(data) {

        const sampleOrder = new Map(

            getExpectedSamples().map(
                (sample, index) => [sample, index]
            )

        );


        return [...data].sort((a, b) => {

            const orderA =
                sampleOrder.get(a.sample) ??
                Number.MAX_SAFE_INTEGER;

            const orderB =
                sampleOrder.get(b.sample) ??
                Number.MAX_SAFE_INTEGER;

            return orderA - orderB;

        });

    }


    function getDisplayData() {

        const sortMode =
            getElement("normalization-sort").value;

        const sorted =
            sortByProjectOrder(calculatedData);


        switch (sortMode) {

            case "fly-ascending":

                return sorted.sort(
                    (a, b) => a.flyPercent - b.flyPercent
                );


            case "fly-descending":

                return sorted.sort(
                    (a, b) => b.flyPercent - a.flyPercent
                );


            case "factor-ascending":

                return sorted.sort(
                    (a, b) => a.normFactor - b.normFactor
                );


            case "factor-descending":

                return sorted.sort(
                    (a, b) => b.normFactor - a.normFactor
                );


            default:

                return sorted;

        }

    }


    // ==================================================
    // 8. UPDATE DATASET SUMMARY
    // ==================================================

    function updateSummary(data, validation) {

        const totalMouse = data.reduce(
            (sum, row) => sum + BigInt(row.mouse),
            0n
        );

        const totalFly = data.reduce(
            (sum, row) => sum + BigInt(row.fly),
            0n
        );


        getElement("uploaded-sample-count")
            .textContent = data.length;


        getElement("matched-sample-count")
            .textContent =
                `${validation.matchedSamples.length}` +
                ` / ${new Set(validation.expectedSamples).size}`;


        getElement("total-mouse-fragments")
            .textContent = totalMouse.toLocaleString("en-US");


        getElement("total-fly-fragments")
            .textContent = totalFly.toLocaleString("en-US");

    }


    // ==================================================
    // 9. DISPLAY VALIDATION RESULTS
    // ==================================================

    function updateValidationResults(validation) {

        const container =
            getElement("validation-results");

        container.replaceChildren();


        function addMessage(message, type) {

            const item = createElement(
                "div",
                `validation-message ${type}`,
                message
            );

            container.appendChild(item);

        }


        if (validation.valid) {

            addMessage(
                "✓ All expected samples matched successfully.",
                "validation-success"
            );

            addMessage(
                "✓ All samples contain nonzero fly fragment counts.",
                "validation-success"
            );

        }


        validation.errors.forEach(error => {

            addMessage(
                "✗ " + error,
                "validation-error"
            );

        });


        validation.warnings.forEach(warning => {

            addMessage(
                "⚠ " + warning,
                "validation-warning"
            );

        });

    }


    // ==================================================
    // 10. DISPLAY RAW FRAGMENT COUNTS
    // ==================================================

    function updateFragmentTable(data, validation) {

        const tbody =
            getElement("fragment-table-body");

        tbody.replaceChildren();


        const sortedData =
            sortByProjectOrder(data);

        const expectedSet =
            new Set(validation.expectedSamples);


        sortedData.forEach(row => {

            const tr = document.createElement("tr");


            function addCell(value) {

                const td = createElement(
                    "td",
                    "",
                    value
                );

                tr.appendChild(td);

                return td;

            }


            addCell(row.sample);
            addCell(formatNumber(row.mouse));
            addCell(formatNumber(row.fly));


            const messages = [];

            let state = "valid";


            if (!expectedSet.has(row.sample)) {

                messages.push("Unexpected sample");

                state = "error";

            }


            if (row.fly === 0) {

                messages.push("Zero fly fragments");

                state = "error";

            }


            if (row.mouse === 0) {

                messages.push("Zero mouse fragments");

                if (state !== "error") {
                    state = "warning";
                }

            }


            const statusCell = addCell(

                messages.length > 0

                    ? messages.join("; ")

                    : "✓ Valid"

            );


            statusCell.className =
                `table-status-${state}`;


            tbody.appendChild(tr);

        });

    }


    // ==================================================
    // 11. CALCULATE SUMMARY STATISTICS
    // ==================================================

    function calculateMedian(values) {

        const sorted = [...values].sort(
            (a, b) => a - b
        );

        const middle = Math.floor(sorted.length / 2);


        if (sorted.length % 2 === 0) {

            return (
                sorted[middle - 1] +
                sorted[middle]
            ) / 2;

        }

        return sorted[middle];

    }


    function updateCalculatedSummary(data) {

        const flyPercentages = data.map(
            row => row.flyPercent
        );

        const factors = data.map(
            row => row.normFactor
        );


        const meanFly = flyPercentages.reduce(
            (sum, value) => sum + value,
            0
        ) / data.length;


        const medianFly =
            calculateMedian(flyPercentages);


        const minFactor = factors.reduce(
            (min, value) => Math.min(min, value),
            Infinity
        );

        const maxFactor = factors.reduce(
            (max, value) => Math.max(max, value),
            0
        );


        getElement("mean-fly-percent")
            .textContent = formatPercent(meanFly);


        getElement("median-fly-percent")
            .textContent = formatPercent(medianFly);


        getElement("min-norm-factor")
            .textContent = formatFactor(minFactor);


        getElement("max-norm-factor")
            .textContent = formatFactor(maxFactor);

    }


    // ==================================================
    // 12. FRAGMENT DISTRIBUTION CHART
    // ==================================================

    function updateDistributionChart(data) {

        const container =
            getElement("fragment-distribution-chart");

        container.replaceChildren();


        data.forEach(row => {

            const chartRow = createElement(
                "div",
                "distribution-row"
            );


            const header = createElement(
                "div",
                "distribution-header"
            );


            const sampleName = createElement(
                "span",
                "chart-sample-name",
                row.sample
            );


            const percentages = createElement(
                "span",
                "chart-value",
                `Mouse: ${formatPercent(row.mousePercent)} | ` +
                `Fly: ${formatPercent(row.flyPercent)}`
            );


            header.append(sampleName, percentages);


            const track = createElement(
                "div",
                "distribution-track"
            );

            track.setAttribute("role", "img");

            track.setAttribute(
                "aria-label",
                `${row.sample}: ${percentages.textContent}`
            );


            // Mouse portion

            const mouseBar = createElement(
                "div",
                "distribution-mouse"
            );

            mouseBar.style.width =
                `${row.mousePercent}%`;

            mouseBar.title =
                `Mouse: ${formatPercent(row.mousePercent)}`;


            if (row.mousePercent >= 12) {

                mouseBar.textContent =
                    formatPercent(row.mousePercent);

            }


            // Fly portion

            const flyBar = createElement(
                "div",
                "distribution-fly"
            );

            flyBar.style.width =
                `${row.flyPercent}%`;

            flyBar.title =
                `Fly: ${formatPercent(row.flyPercent)}`;


            if (row.flyPercent >= 12) {

                flyBar.textContent =
                    formatPercent(row.flyPercent);

            }


            track.append(mouseBar, flyBar);

            chartRow.append(header, track);

            container.appendChild(chartRow);

        });


        // Percentage axis

        const axis = createElement(
            "div",
            "distribution-axis"
        );


        [0, 25, 50, 75, 100].forEach(value => {

            axis.appendChild(
                createElement("span", "", `${value}%`)
            );

        });


        container.appendChild(axis);

    }


    // ==================================================
    // 13. NORMALIZATION FACTOR CHART
    // ==================================================

    function getNiceAxisMaximum(maxValue) {

        const target =
            Math.max(1, maxValue) * 1.1;

        const roughStep = target / 5;

        const magnitude = Math.pow(
            10,
            Math.floor(Math.log10(roughStep))
        );

        const normalizedStep =
            roughStep / magnitude;

        const niceStep = [1, 2, 2.5, 5, 10]
            .find(value => value >= normalizedStep)
            * magnitude;


        return {

            max: Math.ceil(target / niceStep) * niceStep,

            step: niceStep

        };

    }


    function updateFactorChart(data) {

        const container =
            getElement("normalization-factor-chart");

        container.replaceChildren();


        const largestFactor = data.reduce(
            (max, row) => Math.max(max, row.normFactor),
            0
        );


        const scale =
            getNiceAxisMaximum(largestFactor);


        const referencePosition =
            (1 / scale.max) * 100;


        data.forEach(row => {

            const chartRow = createElement(
                "div",
                "factor-row"
            );


            const header = createElement(
                "div",
                "distribution-header"
            );


            header.append(

                createElement(
                    "span",
                    "chart-sample-name",
                    row.sample
                ),

                createElement(
                    "span",
                    "chart-value",
                    formatFactor(row.normFactor)
                )

            );


            const track = createElement(
                "div",
                "factor-track"
            );

            track.setAttribute("role", "img");

            track.setAttribute(
                "aria-label",
                `${row.sample}: normalization factor ${formatFactor(row.normFactor)}`
            );


            const bar = createElement(
                "div",
                "factor-bar"
            );


            bar.style.width =
                `${(row.normFactor / scale.max) * 100}%`;

            bar.title =
                `Normalization factor: ${formatFactor(row.normFactor)}`;


            const reference = createElement(
                "div",
                "factor-reference-line"
            );


            reference.style.left =
                `${referencePosition}%`;

            reference.title =
                "Reference normalization factor = 1";


            track.append(bar, reference);

            chartRow.append(header, track);

            container.appendChild(chartRow);

        });


        // Dynamically scaled horizontal axis

        const axis = createElement(
            "div",
            "factor-axis"
        );


        const tickCount =
            Math.round(scale.max / scale.step);


        for (let i = 0; i <= tickCount; i++) {

            const value = i * scale.step;

            const label = Number(
                value.toPrecision(10)
            ).toLocaleString("en-US", {
                maximumFractionDigits: 6
            });


            const tick = createElement(
                "span",
                "factor-axis-tick",
                label
            );


            tick.style.left =
                `${(value / scale.max) * 100}%`;


            axis.appendChild(tick);

        }


        container.appendChild(axis);

    }


    // ==================================================
    // 14. DISPLAY CALCULATED RESULTS TABLE
    // ==================================================

    function updateCalculatedTable(data) {

        const tbody =
            getElement("calculated-table-body");

        tbody.replaceChildren();


        data.forEach(row => {

            const tr = document.createElement("tr");


            const values = [

                row.sample,

                formatNumber(row.total),

                formatPercent(row.mousePercent),

                formatPercent(row.flyPercent),

                formatFactor(row.normFactor)

            ];


            values.forEach((value, index) => {

                const td = createElement(
                    "td",
                    index === 4 ? "norm-factor-cell" : "",
                    value
                );

                tr.appendChild(td);

            });


            tbody.appendChild(tr);

        });

    }


    // ==================================================
    // 15. UPDATE ALL CALCULATED VISUALIZATIONS
    // ==================================================

    function updateCalculatedViews() {

        if (calculatedData.length === 0) return;


        const displayData = getDisplayData();


        updateCalculatedSummary(calculatedData);

        updateDistributionChart(displayData);

        updateFactorChart(displayData);

        updateCalculatedTable(displayData);

    }


    // ==================================================
    // 16. CLEAR CALCULATED RESULTS
    // ==================================================

    function clearCalculatedResults() {

        calculatedData = [];


        getElement("calculated-results")
            .hidden = true;


        getElement("fragment-distribution-chart")
            .replaceChildren();


        getElement("normalization-factor-chart")
            .replaceChildren();


        getElement("calculated-table-body")
            .replaceChildren();


        [
            "mean-fly-percent",
            "median-fly-percent",
            "min-norm-factor",
            "max-norm-factor"
        ].forEach(id => {

            getElement(id).textContent = "—";

        });

    }


    // ==================================================
    // 17. UPDATE CALCULATOR
    // ==================================================

    function updateCalculator() {

        if (fragmentData.length === 0) return;


        const validation =
            validateDataset(fragmentData);


        updateSummary(fragmentData, validation);

        updateValidationResults(validation);

        updateFragmentTable(fragmentData, validation);


        getElement("normalization-results")
            .hidden = false;


        // Do not calculate factors for invalid datasets

        if (!validation.valid) {

            clearCalculatedResults();

            setStatus(
                "Dataset loaded, but validation errors must be resolved.",
                "error"
            );

            return;

        }


        // Calculate and display normalization results

        calculatedData =
            calculateNormalization(fragmentData);


        updateCalculatedViews();


        getElement("calculated-results")
            .hidden = false;


        if (validation.warnings.length > 0) {

            setStatus(
                "Normalization factors calculated with warnings. Review before proceeding.",
                "warning"
            );

        } else {

            setStatus(
                "✓ Dataset validated and normalization factors calculated successfully.",
                "valid"
            );

        }

    }


    // ==================================================
    // 18. HANDLE FILE UPLOAD
    // ==================================================

    async function handleFileUpload(event) {

        const currentUpload = ++uploadVersion;

        const file = event.target.files[0];

        fragmentData = [];

        clearCalculatedResults();


        getElement("normalization-results")
            .hidden = true;


        if (!file) {

            getElement("uploaded-filename")
                .textContent = "No file selected";

            setStatus("", "");

            return;

        }


        getElement("uploaded-filename")
            .textContent = file.name;


        setStatus("Reading fragment counts...", "");


        try {

            const text = await file.text();


            if (currentUpload !== uploadVersion) return;


            fragmentData = parseTSV(text);


            getElement("normalization-sort")
                .value = "project";


            updateCalculator();

        } catch (error) {

            if (currentUpload !== uploadVersion) return;


            fragmentData = [];

            clearCalculatedResults();


            getElement("normalization-results")
                .hidden = true;


            setStatus(error.message, "error");

            console.error(error);

        }

    }


    // ==================================================
    // 19. CLEAR DATA
    // ==================================================

    function clearData() {

        uploadVersion++;

        fragmentData = [];

        clearCalculatedResults();


        getElement("fragment-tsv").value = "";


        getElement("uploaded-filename")
            .textContent = "No file selected";


        getElement("normalization-results")
            .hidden = true;


        getElement("fragment-table-body")
            .replaceChildren();


        getElement("validation-results")
            .replaceChildren();


        getElement("normalization-sort")
            .value = "project";


        setStatus("", "");

    }


    // ==================================================
    // 20. EVENT LISTENERS
    // ==================================================

    getElement("fragment-tsv")
        .addEventListener("change", handleFileUpload);


    getElement("clear-normalization")
        .addEventListener("click", clearData);


    getElement("sample-list")
        .addEventListener("input", updateCalculator);


    getElement("normalization-sort")
        .addEventListener("change", updateCalculatedViews);

});

