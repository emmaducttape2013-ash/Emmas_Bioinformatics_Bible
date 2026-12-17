
#!/bin/bash --login

set -euo pipefail

module purge
module load SAMtools/1.18-GCC-12.3.0

# ==================================================
# Project configuration
# ==================================================

project_id={{PROJECT_ID}}
project_dir={{PROJECT_DIRECTORY}}
genome_index={{GENOME_INDEX}}
genome_name=$(basename "$genome_index")

mapq={{MAPQ}}

cd "$project_dir"

# ==================================================
# Sample directories
# ==================================================

{{SAMPLE_ARRAY}}

# ==================================================
# Output file
# ==================================================

output="${project_id}_spike_normalization_fragments.tsv"

echo "=========================================="
echo "ChIP-seq Spike-in Fragment Quantification"
echo "Project: $project_id"
echo "Genome: $genome_name"
echo "MAPQ threshold: $mapq"
echo "Total samples: ${#samples[@]}"
echo "=========================================="

# ==================================================
# Validate input BAM files
# ==================================================

for sample in "${samples[@]}"; do

    sample_name=$(basename "$sample")
    sample_dir="${sample}/${genome_name}_align"

    mouse_bam="${sample_dir}/${sample_name}_mouse_q${mapq}_mm9.bam"
    fly_bam="${sample_dir}/${sample_name}_fly.q${mapq}.bam"

    if [[ ! -s "$mouse_bam" ]]; then
        echo "ERROR: Missing or empty mouse BAM:"
        echo "$mouse_bam"
        exit 1
    fi

    if [[ ! -s "$fly_bam" ]]; then
        echo "ERROR: Missing or empty fly BAM:"
        echo "$fly_bam"
        exit 1
    fi

    samtools quickcheck -v "$mouse_bam" "$fly_bam"

done

# ==================================================
# Create temporary output file
# ==================================================

tmp_output=$(mktemp "${output}.tmp.XXXXXX")

trap 'rm -f "$tmp_output"' EXIT

printf "Sample\tMouse_fragments\tFly_fragments\n" \
    > "$tmp_output"

# ==================================================
# Count fragments
# ==================================================

for sample in "${samples[@]}"; do

    sample_name=$(basename "$sample")
    sample_dir="${sample}/${genome_name}_align"

    mouse_bam="${sample_dir}/${sample_name}_mouse_q${mapq}_mm9.bam"
    fly_bam="${sample_dir}/${sample_name}_fly.q${mapq}.bam"

    echo "Processing: $sample_name"

    mouse_fragments=$(samtools view -c -f 66 "$mouse_bam")
    fly_fragments=$(samtools view -c -f 66 "$fly_bam")

    printf "%s\t%s\t%s\n" \
        "$sample_name" \
        "$mouse_fragments" \
        "$fly_fragments" \
        >> "$tmp_output"

    echo "  Mouse fragments: $mouse_fragments"
    echo "  Fly fragments: $fly_fragments"

    if [[ "$fly_fragments" -eq 0 ]]; then
        echo "  WARNING: No fly fragments detected."
    fi

done

# ==================================================
# Finalize output
# ==================================================

mv "$tmp_output" "$output"

echo "=========================================="
echo "Fragment quantification complete."
echo "Output: ${project_dir}/${output}"
echo "=========================================="

