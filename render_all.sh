#!/bin/bash
# Restart-safe full render: PNG frames in chunks of 150, then ffmpeg assembly.
# Safe to re-run: chunks whose frames all exist are skipped.
cd "$(dirname "$0")"
FRAMES=out/frames
mkdir -p "$FRAMES" out
TOTAL=1146
CHUNK=150
for ((start=0; start<TOTAL; start+=CHUNK)); do
  end=$((start+CHUNK-1)); [ $end -ge $TOTAL ] && end=$((TOTAL-1))
  missing=0
  for ((f=start; f<=end; f++)); do
    printf -v name "f%04d.png" $f
    [ -s "$FRAMES/$name" ] || { missing=1; break; }
  done
  if [ $missing -eq 1 ]; then
    echo "== chunk $start-$end =="
    node scripts/render.mjs frames $start $end "$FRAMES" || { echo "CHUNK FAILED $start-$end"; exit 1; }
  else
    echo "== chunk $start-$end already done =="
  fi
done
echo "== assembling =="
ffmpeg -y -v error -framerate 30 -i "$FRAMES/f%04d.png" -i public/audio.mp3 \
  -c:v libx264 -pix_fmt yuv420p -r 30 -c:a aac -b:a 160k -shortest out/popup-book.mp4
echo "== done =="
ffprobe -v error -show_entries format=duration,size -show_entries stream=width,height,codec_name -of default=noprint_wrappers=1 out/popup-book.mp4
