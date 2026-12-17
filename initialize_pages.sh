
#!/bin/bash

set -euo pipefail

create_page() {

    local file="$1"
    local title="$2"

    mkdir -p "$(dirname "$file")"

    if [[ ! -f "$file" ]]; then

        cat > "$file" <<EOF
---
title: "$title"
---

::: {.callout-note}
This section is currently under development.
:::

EOF

        echo "Created: $file"

    else

        echo "Already exists: $file"

    fi
}

# Getting started

create_page "getting-started/terminal.qmd" "Terminal Basics"
create_page "getting-started/hpcc.qmd" "HPCC Guide"
create_page "getting-started/conda.qmd" "Conda Environments"

# Analysis pipelines

create_page "pipelines/index.qmd" "Analysis Pipelines"
create_page "pipelines/plasmidsaurus/index.qmd" "Plasmidsaurus"
create_page "pipelines/htgts/index.qmd" "HTGTS"
create_page "pipelines/3c-htgts/index.qmd" "3C-HTGTS"
create_page "pipelines/chip-seq/index.qmd" "ChIP-seq"
create_page "pipelines/pro-seq/index.qmd" "PRO-seq"
create_page "pipelines/rna-seq/index.qmd" "RNA-seq"
create_page "pipelines/proteomics/index.qmd" "Proteomics"

# Resources

create_page "reference-genomes/index.qmd" "Reference Genomes"
create_page "scripts/index.qmd" "Script Library"
create_page "troubleshooting/index.qmd" "Troubleshooting"
create_page "data-submission/index.qmd" "Data Submission"
create_page "resources/index.qmd" "Additional Resources"

# Supporting directories

mkdir -p images
mkdir -p downloads

echo ""
echo "Bioinformatics Bible initialization complete!"

