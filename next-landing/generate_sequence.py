import cv2
import numpy as np
import os
import glob

# Read the base high-quality image
base_img_path = glob.glob('/Users/soorya/.gemini/antigravity/brain/*/ship_frame_base_*.png')[0]
img = cv2.imread(base_img_path)

if img is None:
    print("Could not load image")
    exit()

height, width = img.shape[:2]

out_dir = '/Users/soorya/Desktop/hackathong/next-landing/public/ship-sequence'
os.makedirs(out_dir, exist_ok=True)

# Generate 120 frames with a dynamic zoom and pan effect
num_frames = 120
for i in range(num_frames):
    progress = i / (num_frames - 1)
    
    # Calculate crop coordinates for zoom
    # Start at 1.0 (full image), end at 0.6 (zoomed in)
    zoom_factor = 1.0 - (progress * 0.4) 
    
    # Calculate pan (move focal point slightly right and down)
    # focal point starts at center (0.5, 0.5), moves to (0.6, 0.6)
    focal_x = 0.5 + (progress * 0.1)
    focal_y = 0.5 + (progress * 0.1)
    
    crop_w = int(width * zoom_factor)
    crop_h = int(height * zoom_factor)
    
    start_x = int((width * focal_x) - (crop_w / 2))
    start_y = int((height * focal_y) - (crop_h / 2))
    
    # Ensure bounds
    start_x = max(0, min(start_x, width - crop_w))
    start_y = max(0, min(start_y, height - crop_h))
    
    # Perform crop
    cropped = img[start_y:start_y+crop_h, start_x:start_x+crop_w]
    
    # Resize back to original resolution (optional, but keeps file sizes consistent)
    # For a web sequence, resizing down is better for performance. Let's strictly output 1920x1080.
    resized = cv2.resize(cropped, (1920, 1080), interpolation=cv2.INTER_LANCZOS4)
    
    # Save as webp for high quality and small file size
    frame_num = str(i + 1).zfill(3)
    out_path = os.path.join(out_dir, f'frame_{frame_num}.webp')
    cv2.imwrite(out_path, resized, [cv2.IMWRITE_WEBP_QUALITY, 90])
    
print("Sequence generation complete.")
