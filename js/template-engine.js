
// ==================================================
// UNIVERSAL SCRIPT TEMPLATE ENGINE
// ==================================================

window.TemplateEngine = {

    // ==================================================
    // 1. LOAD EXTERNAL TEMPLATE
    // ==================================================

    async loadTemplate(path) {

        const response = await fetch(path);

        if (!response.ok) {

            throw new Error(
                `Could not load template: ${response.status}`
            );

        }

        const template = await response.text();

        // Ensure Unix line endings
        return template.replace(/\r\n?/g, "\n");

    },


    // ==================================================
    // 2. REPLACE TEMPLATE PLACEHOLDERS
    // ==================================================

    render(template, values) {

        return template.replace(
            /\{\{([A-Z0-9_]+)\}\}/g,

            (match, key) => {

                if (!Object.prototype.hasOwnProperty.call(
                    values, key
                )) {

                    throw new Error(
                        `Missing template variable: ${key}`
                    );

                }

                return String(values[key]);

            }

        );

    },


    // ==================================================
    // 3. COPY SCRIPT
    // ==================================================

    async copyScript(script) {

        await navigator.clipboard.writeText(script);

    },


    // ==================================================
    // 4. DOWNLOAD SCRIPT
    // ==================================================

    downloadScript(script, filename) {

        const blob = new Blob(
            [script],
            { type: "text/plain;charset=utf-8" }
        );

        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");

        link.href = url;
        link.download = filename;

        document.body.appendChild(link);

        link.click();
        link.remove();

        setTimeout(() => {

            URL.revokeObjectURL(url);

        }, 1000);

    }

};
