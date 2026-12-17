document.addEventListener("DOMContentLoaded", function () {

    const generator = document.getElementById("slurm-generator");

    if (!generator) return;

    const jobName = document.getElementById("job-name");
    const cpus = document.getElementById("cpus");
    const memory = document.getElementById("memory");
    const walltime = document.getElementById("walltime");

    const preview = document.getElementById("script-preview");
    const copyButton = document.getElementById("copy-script");
    const downloadButton = document.getElementById("download-script");
    const status = document.getElementById("generator-status");


    // Validate user inputs

    function validateInputs() {

        return (
            /^[A-Za-z0-9_.-]+$/.test(jobName.value) &&
            /^[1-9][0-9]*$/.test(cpus.value) &&
            /^[1-9][0-9]*$/.test(memory.value) &&
            /^\d{2,3}:[0-5]\d:[0-5]\d$/.test(walltime.value)
        );

    }


    // Generate the Bash script

    function generateScript() {

        return `#!/bin/bash --login

#SBATCH --job-name=${jobName.value}
#SBATCH --cpus-per-task=${cpus.value}
#SBATCH --mem=${memory.value}G
#SBATCH --time=${walltime.value}
#SBATCH --output=%x_%j.log

set -euo pipefail

# ==================================================
# Load required software
# ==================================================


# ==================================================
# Define variables
# ==================================================


# ==================================================
# Run analysis
# ==================================================

echo "Job started: $(date)"


echo "Job completed: $(date)"
`;

    }


    // Update the live preview

    function updatePreview() {

        const valid = validateInputs();

        preview.textContent = valid
            ? generateScript()
            : "# Please enter valid job parameters.";

        copyButton.disabled = !valid;
        downloadButton.disabled = !valid;

        status.textContent = valid
            ? ""
            : "Check your job name, CPUs, memory, and walltime.";

    }


    // Update whenever an input changes

    generator.querySelectorAll("input").forEach(input => {

        input.addEventListener("input", updatePreview);

    });


    // Copy the generated script

    copyButton.addEventListener("click", async function () {

        if (!validateInputs()) return;

        try {

            await navigator.clipboard.writeText(generateScript());

            status.textContent = "Script copied to clipboard!";

        } catch (error) {

            status.textContent =
                "Clipboard unavailable. Please copy from the preview.";

        }

    });


    // Download the generated script

    downloadButton.addEventListener("click", function () {

        if (!validateInputs()) return;

        const script = generateScript();

        const blob = new Blob(
            [script],
            { type: "text/plain;charset=utf-8" }
        );

        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");

        link.href = url;
        link.download = `${jobName.value}.sh`;

        document.body.appendChild(link);

        link.click();

        link.remove();

        setTimeout(() => URL.revokeObjectURL(url), 1000);

        status.textContent = "Script download requested!";

    });


    // Generate the initial preview

    updatePreview();

});
