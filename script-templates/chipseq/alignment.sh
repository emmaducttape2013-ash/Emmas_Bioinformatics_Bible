#!/bin/bash --login
#SBATCH --job-name={{PROJECT_ID}}
#SBATCH --output=logs/{{PROJECT_ID}}_%A_%a.log
#SBATCH --error=logs/{{PROJECT_ID}}_%A_%a.log
#SBATCH --time={{WALLTIME}}
#SBATCH --ntasks=1
#SBATCH --cpus-per-task={{CPUS}}
#SBATCH --mem={{MEMORY}}G
#SBATCH --array={{ARRAY_RANGE}}
{{EMAIL_DIRECTIVES}}

set -euo pipefail

module purge
module load Bowtie2/2.5.1-GCC-12.3.0
module load SAMtools/1.18-GCC-12.3.0
module load cutadapt/5.0-GCCcore-12.3.0

# ==================================================
# Project configuration
# ==================================================

project_dir={{PROJECT_DIRECTORY}}
genome_index={{GENOME_INDEX}}
genome_name=$(basename "$genome_index")
chrom_info={{CHROM_INFO}}

min_length={{MIN_LENGTH}}
mapq={{MAPQ}}
macs2_qvalue={{MACS2_QVALUE}}

cd "$project_dir"

# ==================================================
# Sample directories
# ==================================================

{{SAMPLE_ARRAY}}

sample=${samples[$SLURM_ARRAY_TASK_ID]}
sample_name=$(basename "$sample")

echo "=========================================="
echo "ChIP-Seq mm9 and Drosophila Alignment"
echo "Sample: $sample_name"
echo "Array task: $SLURM_ARRAY_TASK_ID"
echo "=========================================="

sample_dir="${sample}/${genome_name}_align"

mkdir -p "$sample_dir"
cd "$sample_dir"

echo "Genome: $genome_name"
echo "Output directory: $sample_dir"

# ==================================================
# Find FASTQ files
# ==================================================

shopt -s nullglob

R1_files=("$sample"/"${sample_name}"_*_1.fq.gz)
R2_files=("$sample"/"${sample_name}"_*_2.fq.gz)

shopt -u nullglob

if [[ ${#R1_files[@]} -ne 1 || ${#R2_files[@]} -ne 1 ]]; then
    echo "ERROR: Expected exactly one R1 and one R2 FASTQ."
    echo "Sample: $sample_name"
    echo "R1 files found: ${#R1_files[@]}"
    echo "R2 files found: ${#R2_files[@]}"
    exit 1
fi

R1="${R1_files[0]}"
R2="${R2_files[0]}"

echo "R1: $R1"
echo "R2: $R2"

# ==================================================
# Adapter trimming
# ==================================================

cutadapt \
    -a AGATCGGAAGAGCACACGTCTGAACTCCAGTCA \
    -A AGATCGGAAGAGCGTCGTGTAGGGAAAGAGTGT \
    -m "$min_length" \
    -o "${sample_name}_R1_trimmed.fq.gz" \
    -p "${sample_name}_R2_trimmed.fq.gz" \
    "$R1" \
    "$R2"

# ==================================================
# Bowtie2 alignment
# ==================================================

bowtie2 \
    -x "$genome_index" \
    -1 "${sample_name}_R1_trimmed.fq.gz" \
    -2 "${sample_name}_R2_trimmed.fq.gz" \
    -p "$SLURM_CPUS_PER_TASK" \
    -S "${sample_name}_trim.sam"

# ==================================================
# BAM processing and duplicate removal
# ==================================================

samtools view -bhS \
    "${sample_name}_trim.sam" \
    -o "${sample_name}_trim.bam"

samtools sort -n \
    "${sample_name}_trim.bam" \
    -o "${sample_name}_trim.sorted.bam"

samtools fixmate -m \
    "${sample_name}_trim.sorted.bam" \
    "${sample_name}_trim.fixmate.bam"

samtools sort \
    "${sample_name}_trim.fixmate.bam" \
    -o "${sample_name}_trim.fixmate.sorted.bam"

samtools markdup -s -r \
    "${sample_name}_trim.fixmate.sorted.bam" \
    "${sample_name}_trim.dedup.bam"

samtools index \
    "${sample_name}_trim.dedup.bam"

# ==================================================
# Mapping quality filtering
# ==================================================

samtools view -b -q "$mapq" \
    "${sample_name}_trim.dedup.bam" \
    > "${sample_name}_trim.dedup.q${mapq}.bam"

samtools index \
    "${sample_name}_trim.dedup.q${mapq}.bam"

# ==================================================
# Separate mouse and Drosophila alignments
# ==================================================

samtools idxstats "${sample_name}_trim.dedup.q${mapq}.bam" |
    awk '$1 ~ /^mouse_/ {print $1}' > mouse_chroms.txt

samtools idxstats "${sample_name}_trim.dedup.q${mapq}.bam" |
    awk '$1 ~ /^fly_/ {print $1}' > fly_chroms.txt

if [[ ! -s mouse_chroms.txt || ! -s fly_chroms.txt ]]; then
    echo "ERROR: Expected mouse_ and fly_ chromosome prefixes."
    exit 1
fi

mapfile -t mouse_chroms < mouse_chroms.txt
mapfile -t fly_chroms < fly_chroms.txt

samtools view -b \
    "${sample_name}_trim.dedup.q${mapq}.bam" \
    "${mouse_chroms[@]}" \
    > "${sample_name}_mouse.q${mapq}.bam"

samtools view -b \
    "${sample_name}_trim.dedup.q${mapq}.bam" \
    "${fly_chroms[@]}" \
    > "${sample_name}_fly.q${mapq}.bam"

samtools index "${sample_name}_mouse.q${mapq}.bam"
samtools index "${sample_name}_fly.q${mapq}.bam"

# ==================================================
# Prepare MACS2 environment
# ==================================================

mkdir -p macs2_peaks

module purge
module load MACS2/2.2.9.1-foss-2022b
module load SAMtools/1.17-GCC-12.2.0
module load UCSC_Tools/19.4.2024-linux-x86_64

# ==================================================
# Restore mm9 chromosome names
# ==================================================

samtools view -H \
    "${sample_name}_mouse.q${mapq}.bam" \
    > "${sample_name}_header.txt"

sed 's/SN:mouse_/SN:/g' \
    "${sample_name}_header.txt" \
    > "${sample_name}_header_mm9.txt"

samtools reheader \
    "${sample_name}_header_mm9.txt" \
    "${sample_name}_mouse.q${mapq}.bam" \
    > "${sample_name}_mouse_q${mapq}_mm9.bam"

samtools index \
    "${sample_name}_mouse_q${mapq}_mm9.bam"

# ==================================================
# MACS2 peak calling
# ==================================================

macs2 callpeak \
    -t "${sample_name}_mouse_q${mapq}_mm9.bam" \
    -n "macs2_peaks/${sample_name}" \
    -f BAMPE \
    -g mm \
    -B \
    --SPMR \
    --call-summits \
    -q "$macs2_qvalue"

# ==================================================
# Generate pre-spike-normalization bigWig
# ==================================================

bedGraphToBigWig \
    "macs2_peaks/${sample_name}_treat_pileup.bdg" \
    "$chrom_info" \
    "macs2_peaks/${sample_name}_nospike.bw"

echo "[DONE] ${sample}"
