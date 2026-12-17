document.addEventListener("DOMContentLoaded", function () {

    const builder = document.getElementById("chipseq-builder");

    if (!builder) return;

    let alignmentTemplate = null;
    let alignmentTemplateError = "";

    let fragmentTemplate = null;
    let fragmentTemplateError = "";


    // ==================================================
    // 1. HELPER FUNCTIONS
    // ==================================================

    function getValue(id) {
        return document.getElementById(id).value.trim();
    }


    // Safely quote a value for Bash

    function bashQuote(value) {
        return "'" + value.replace(/'/g, "'\\''") + "'";
    }


    // ==================================================
    // 2. COLLECT PROJECT CONFIGURATION
    // ==================================================

    function getConfig() {

        const projectID = getValue("project-id");

        const parentDirectory =
            getValue("parent-directory").replace(/\/+$/, "");

        const projectDirectory =
            `${parentDirectory}/${projectID}`;

        const samples = getValue("sample-list")
            .split(/\r?\n/)
            .map(sample => sample.trim())
            .filter(sample => sample !== "");

        return {

            projectID: projectID,
            parentDirectory: parentDirectory,
            projectDirectory: projectDirectory,

            samples: samples,
            sampleCount: samples.length,

            arrayRange: samples.length > 0
                ? `0-${samples.length - 1}`
                : "",

            cpus: getValue("chipseq-cpus"),
            memory: getValue("chipseq-memory"),
            walltime: getValue("chipseq-walltime"),
            email: getValue("chipseq-email"),

            genomeIndex: getValue("genome-index"),
            chromInfo: getValue("chrom-info"),
            minLength: getValue("min-length"),
            mapq: getValue("mapq"),
            macs2Qvalue: getValue("macs2-qvalue")

        };

    }


    // ==================================================
    // 3. VALIDATE CONFIGURATION
    // ==================================================

    function validateConfig(config) {

        const errors = [];

        const validName = value =>
            /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(value);

        const positiveInteger = value =>
            /^[1-9][0-9]*$/.test(value) &&
            Number.isSafeInteger(Number(value));

        const absolutePath = value =>
            value.startsWith("/") &&
            !/[\r\n\0]/.test(value);


        if (!validName(config.projectID)) {
            errors.push("Enter a valid project ID.");
        }

        if (!absolutePath(config.parentDirectory)) {
            errors.push("Enter an absolute parent directory.");
        }

        if (config.samples.length === 0) {
            errors.push("Enter at least one sample.");
        }

        if (config.samples.some(sample => !validName(sample))) {
            errors.push("One or more sample names are invalid.");
        }

        if (new Set(config.samples).size !== config.samples.length) {
            errors.push("Duplicate sample names detected.");
        }

        if (!positiveInteger(config.cpus)) {
            errors.push("CPU count must be a positive integer.");
        }

        if (!positiveInteger(config.memory)) {
            errors.push("Memory must be a positive integer.");
        }

        if (!/^\d{2,3}:[0-5]\d:[0-5]\d$/.test(config.walltime)) {
            errors.push("Walltime must use HH:MM:SS format.");
        }

        if (config.email &&
            !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/
                .test(config.email)) {

            errors.push("Enter a valid email address.");

        }

        if (!absolutePath(config.genomeIndex) ||
            !absolutePath(config.chromInfo)) {

            errors.push("Reference paths must be absolute.");

        }

        if (!positiveInteger(config.minLength)) {
            errors.push("Minimum read length must be positive.");
        }

        if (!/^\d+$/.test(config.mapq) ||
            Number(config.mapq) > 255) {

            errors.push("MAPQ must be an integer from 0 to 255.");

        }

        if (!config.macs2Qvalue ||
            !Number.isFinite(Number(config.macs2Qvalue)) ||
            Number(config.macs2Qvalue) <= 0 ||
            Number(config.macs2Qvalue) > 1) {

            errors.push(
                "MACS2 q-value must be greater than 0 and at most 1."
            );

        }

        return errors;

    }


    // ==================================================
    // 4. GENERATE BASH SAMPLE ARRAY
    // ==================================================

    function generateSampleArray(config) {

        const paths = config.samples.map(sample => {

            return "    " + bashQuote(
                `${config.projectDirectory}/${sample}`
            );

        });

        return [
            "samples=(",
            ...paths,
            ")"
        ].join("\n");

    }


    // ==================================================
    // 5. ALIGNMENT SCRIPT GENERATION
    // ==================================================

    function generateAlignmentScript(config) {

        if (!alignmentTemplate) {

            throw new Error(
                "Alignment template is not loaded."
            );

        }

        const emailDirectives = config.email

            ? [
                "#SBATCH --mail-type=ALL",
                `#SBATCH --mail-user=${config.email}`
            ].join("\n")

            : "# Email notifications disabled";


        const values = {

            PROJECT_ID: config.projectID,

            WALLTIME: config.walltime,

            CPUS: config.cpus,

            MEMORY: config.memory,

            ARRAY_RANGE: config.arrayRange,

            EMAIL_DIRECTIVES: emailDirectives,

            PROJECT_DIRECTORY: bashQuote(
                config.projectDirectory
            ),

            GENOME_INDEX: bashQuote(
                config.genomeIndex
            ),

            CHROM_INFO: bashQuote(
                config.chromInfo
            ),

            MIN_LENGTH: config.minLength,

            MAPQ: Number(config.mapq),

            MACS2_QVALUE: Number(config.macs2Qvalue),

            SAMPLE_ARRAY: generateSampleArray(config)

        };

        return TemplateEngine.render(
            alignmentTemplate,
            values
        );

    }


    // ==================================================
    // 6. UPDATE ALIGNMENT PREVIEW
    // ==================================================

    function updateAlignmentPreview() {

        const config = getConfig();

        const errors = validateConfig(config);

        const preview =
            document.getElementById("alignment-preview");

        const filename =
            document.getElementById("alignment-filename");

        const status =
            document.getElementById("alignment-status");

        const copyButton =
            document.getElementById("copy-alignment");

        const downloadButton =
            document.getElementById("download-alignment");


        copyButton.disabled = true;
        downloadButton.disabled = true;


        filename.textContent = config.projectID

            ? `run_multi_${config.projectID}_spike.sh`

            : "Not configured";


        if (alignmentTemplateError) {

            preview.textContent =
                "# Template loading failed.";

            status.textContent = alignmentTemplateError;

            status.dataset.state = "error";

            return;

        }


        if (!alignmentTemplate) {

            preview.textContent =
                "# Loading alignment template...";

            status.textContent = "";

            return;

        }


        if (errors.length > 0) {

            preview.textContent =
                "# Complete the project configuration above.";

            status.textContent = errors.join(" ");

            status.dataset.state = "error";

            return;

        }


        try {

            const script = generateAlignmentScript(config);

            preview.textContent = script;

            copyButton.disabled = false;
            downloadButton.disabled = false;

            status.textContent =
                "✓ Alignment script generated successfully.";

            status.dataset.state = "valid";

        } catch (error) {

            preview.textContent =
                "# Script generation failed.";

            status.textContent = error.message;

            status.dataset.state = "error";

        }

    }


    // ==================================================
    // 7. FRAGMENT-COUNTING SCRIPT GENERATION
    // ==================================================

    function generateFragmentScript(config) {

        if (!fragmentTemplate) {

            throw new Error(
                "Fragment-counting template is not loaded."
            );

        }

        const values = {

            PROJECT_ID: bashQuote(config.projectID),

            PROJECT_DIRECTORY: bashQuote(
                config.projectDirectory
            ),

            GENOME_INDEX: bashQuote(
                config.genomeIndex
            ),

            MAPQ: Number(config.mapq),

            SAMPLE_ARRAY: generateSampleArray(config)

        };

        return TemplateEngine.render(
            fragmentTemplate,
            values
        );

    }


    // ==================================================
    // 8. UPDATE FRAGMENT SCRIPT PREVIEW
    // ==================================================

    function updateFragmentPreview() {

        const config = getConfig();

        const errors = validateConfig(config);

        const preview =
            document.getElementById("fragment-preview");

        const filename =
            document.getElementById("fragment-filename");

        const output =
            document.getElementById("fragment-output");

        const status =
            document.getElementById("fragment-status");

        const copyButton =
            document.getElementById("copy-fragment");

        const downloadButton =
            document.getElementById("download-fragment");


        copyButton.disabled = true;
        downloadButton.disabled = true;


        filename.textContent =
            "get_spike_norm_factors.sh";


        output.textContent = config.projectID

            ? `${config.projectID}_spike_normalization_fragments.tsv`

            : "Not configured";


        if (fragmentTemplateError) {

            preview.textContent =
                "# Template loading failed.";

            status.textContent = fragmentTemplateError;

            status.dataset.state = "error";

            return;

        }


        if (!fragmentTemplate) {

            preview.textContent =
                "# Loading fragment-counting template...";

            status.textContent = "";

            return;

        }


        if (errors.length > 0) {

            preview.textContent =
                "# Complete the project configuration above.";

            status.textContent = errors.join(" ");

            status.dataset.state = "error";

            return;

        }


        try {

            const script = generateFragmentScript(config);

            preview.textContent = script;

            copyButton.disabled = false;
            downloadButton.disabled = false;

            status.textContent =
                "✓ Fragment-counting script generated successfully.";

            status.dataset.state = "valid";

        } catch (error) {

            preview.textContent =
                "# Script generation failed.";

            status.textContent = error.message;

            status.dataset.state = "error";

        }

    }


    // ==================================================
    // 9. UPDATE INTERFACE
    // ==================================================

    function updateBuilder() {

        const config = getConfig();

        const errors = validateConfig(config);


        document.getElementById("project-directory")
            .textContent =
                config.projectID && config.parentDirectory
                    ? config.projectDirectory
                    : "Not configured";


        document.getElementById("sample-count")
            .textContent = config.sampleCount;


        document.getElementById("array-range")
            .textContent = config.arrayRange || "—";


        const preview =
            document.getElementById("sample-array-preview");

        const status =
            document.getElementById("chipseq-status");


        if (errors.length > 0) {

            preview.textContent =
                "# Complete the project configuration.";

            status.textContent = errors.join(" ");

            status.dataset.state = "error";

        } else {

            preview.textContent =
                `#SBATCH --array=${config.arrayRange}\n\n` +
                generateSampleArray(config);

            status.textContent =
                "✓ Project configuration is valid.";

            status.dataset.state = "valid";

        }


        // Update all analysis script previews

        updateAlignmentPreview();

        updateFragmentPreview();

    }


    // ==================================================
    // 10. PROJECT CONFIGURATION EVENT LISTENERS
    // ==================================================

    builder.querySelectorAll("input, textarea")
        .forEach(element => {

            if (element.id === "chipseq-email") {

                element.addEventListener(
                    "blur",
                    updateBuilder
                );

            } else {

                element.addEventListener(
                    "input",
                    updateBuilder
                );

            }

        });


    // ==================================================
    // 11. COPY ALIGNMENT SCRIPT
    // ==================================================

    document.getElementById("copy-alignment")
        .addEventListener("click", async function () {

            const status =
                document.getElementById("alignment-status");

            try {

                const config = getConfig();

                const errors = validateConfig(config);

                if (errors.length > 0) {

                    throw new Error(errors.join(" "));

                }

                const script =
                    generateAlignmentScript(config);

                await TemplateEngine.copyScript(script);

                status.textContent =
                    "✓ Alignment script copied to clipboard.";

                status.dataset.state = "valid";

            } catch (error) {

                status.textContent = error.message;

                status.dataset.state = "error";

            }

        });


    // ==================================================
    // 12. DOWNLOAD ALIGNMENT SCRIPT
    // ==================================================

    document.getElementById("download-alignment")
        .addEventListener("click", function () {

            const status =
                document.getElementById("alignment-status");

            try {

                const config = getConfig();

                const errors = validateConfig(config);

                if (errors.length > 0) {

                    throw new Error(errors.join(" "));

                }

                const script =
                    generateAlignmentScript(config);

                const filename =
                    `run_multi_${config.projectID}_spike.sh`;

                TemplateEngine.downloadScript(
                    script,
                    filename
                );

                status.textContent =
                    "✓ Alignment script download requested.";

                status.dataset.state = "valid";

            } catch (error) {

                status.textContent = error.message;

                status.dataset.state = "error";

            }

        });


    // ==================================================
    // 13. COPY FRAGMENT-COUNTING SCRIPT
    // ==================================================

    document.getElementById("copy-fragment")
        .addEventListener("click", async function () {

            const status =
                document.getElementById("fragment-status");

            try {

                const config = getConfig();

                const errors = validateConfig(config);

                if (errors.length > 0) {

                    throw new Error(errors.join(" "));

                }

                const script =
                    generateFragmentScript(config);

                await TemplateEngine.copyScript(script);

                status.textContent =
                    "✓ Fragment-counting script copied to clipboard.";

                status.dataset.state = "valid";

            } catch (error) {

                status.textContent = error.message;

                status.dataset.state = "error";

            }

        });


    // ==================================================
    // 14. DOWNLOAD FRAGMENT-COUNTING SCRIPT
    // ==================================================

    document.getElementById("download-fragment")
        .addEventListener("click", function () {

            const status =
                document.getElementById("fragment-status");

            try {

                const config = getConfig();

                const errors = validateConfig(config);

                if (errors.length > 0) {

                    throw new Error(errors.join(" "));

                }

                const script =
                    generateFragmentScript(config);

                TemplateEngine.downloadScript(
                    script,
                    "get_spike_norm_factors.sh"
                );

                status.textContent =
                    "✓ Fragment-counting script download requested.";

                status.dataset.state = "valid";

            } catch (error) {

                status.textContent = error.message;

                status.dataset.state = "error";

            }

        });


    // ==================================================
    // 15. LOAD ANALYSIS TEMPLATES
    // ==================================================

    async function initializeBuilder() {

        // Load alignment template

        try {

            alignmentTemplate =
                await TemplateEngine.loadTemplate(
                    "../script-templates/chipseq/alignment.sh"
                );

        } catch (error) {

            alignmentTemplateError = error.message;

            console.error(error);

        }


        // Load fragment-counting template

        try {

            fragmentTemplate =
                await TemplateEngine.loadTemplate(
                    "../script-templates/chipseq/fragment-counts.sh"
                );

        } catch (error) {

            fragmentTemplateError = error.message;

            console.error(error);

        }


        // Refresh interface after templates have loaded

        updateBuilder();

    }


    // ==================================================
    // 16. INITIAL PAGE SETUP
    // ==================================================

    updateBuilder();

    initializeBuilder();

});
