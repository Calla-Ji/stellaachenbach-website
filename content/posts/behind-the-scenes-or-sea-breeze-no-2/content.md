Many of you loved the first BTS article about Sea Breeze; here comes edition two. Thank you guys for waiting for the second part of the BTS Sea Breeze series. This article took me a while to prepare because too many distractions happening at once. Among [ETH Denver](https://www.tiktok.com/@stellaachenbach/video/7479038894583926038), there was also an unforeseen period of adopting the "Buffiflu," finishing my term as Lead Steward at [Unlock Protocol](https://unlock-protocol.com/) DAO, and so much more. But I am back now and getting some good stuff into your hands.

  

What is Substance Designer?
---------------------------

Now, let's jump into this more detailed review of my collaboration for Sea Breeze with [SenkDesign](https://www.tiktok.com/@senkdesign) from the end of last year! The goal is to provide an in-depth explanation of how I create digital fabrics using visual coding in [Substance Designer](https://www.adobe.com/products/substance3d/apps/designer.html). The tool mentioned is part of the 3D suite with Adobe and specializes in creating procedural textures. The advantage of a tool like this is that you can generate multiple variations of your ideas in seconds and turn the results into [high-end texture maps](https://textura.ai/texture-maps-3d-models/) for your 3D fashion, characters, and environments. In comparison to AI, it delivers absolute control over every detail and produces high-quality outputs that can be transferred directly into 3D modeling tools and game engines with suitable plugins. While maintaining complete control over every step, it also ensures consistency.

If you are a beginner in 3D or Substance, you might wonder even more why you should learn a tool like this when you can produce seamless patterns with AI. It's an easy but multifaceted answer that starts with a question: Why do we still have oil paintings when there are computer graphics?

It's not entirely for the same reason, but perhaps it's a similar one where control is a factor. If you want to tell a specific story with your designs and your goal is to impress with high-quality and unique output, Substance is a tool you might want to learn. Substance does much more than produce seamless and procedural patterns. It generates texture maps that can define how your lighting and environment interact with your textured objects.

  

Building the Fabric in Layers
-----------------------------

The fabric I chose for this is my personal favorite. While working on the project with Laura, I gave it a very creative name, 😂 "No3." The fabric is a multicolor silk chiffon with light metalized glass beading.

Every 3D material I create to me is a layered system. So I ask myself, what is the most essential element that is needed? In our case, that is the fabric itself. I start by layering and blending different nodes that create the base feel of the fabric. Sometimes I do use physical references (fabric swatches), especially when it comes to the final touches at a later stage.

![](https://storage.googleapis.com/papyrus_images/d666653017972387d729abb4f3671bc6.png)

Fabric Base

I continue to explore the question of what the next layer is until the uppermost part of a 3D material has been reached. In our case, the next step involves weaving shapes on top of the base fabric using a metallic thread. I created two versions, but ended up liking this one more. It felt more refined and suitable for the fabric material at hand:

![](https://storage.googleapis.com/papyrus_images/20b476ac219e7cab8f07525414052ae4.png)

Fabric for Patches (Symbols)

Next, I combined the woven fabric with the shape arrangement below. I wanted to re-create Laura's original pattern with as much detail as possible, which meant blending a lot of individual shapes in case I wanted to experiment with the layout later on. As you can tell, the blending node is the most essential one in this repetitive process, together with the transform node:

![](https://storage.googleapis.com/papyrus_images/971d3eec9da73f27b33ff87fdd255aba.png)

Shape/Pattern Blending

Ultimately, we need to take a quick side step at this point to create the beads and the threading of the beads. This process consists of two blocks, one that defines the little thread and another that creates the bead itself before blending both shapes together so they can be repeated in an array:

![](https://storage.googleapis.com/papyrus_images/3f006e4bfa379cf035d341bbfd58599d.png)

Thread and Bead

The most important step now is not only blending all the different layers in the proper order together, but also translating the beads to an array around the existing shapes. This part used to be tricky, but with the still relatively new Spline and Path nodes, it now works like magic by using a "Mask to Paths" node, followed by a "Paths to Spline" one, and lastly a "Scatter on Spline Grayscale" node. The general order of blending can vary, but for the most part, I stick with the same process of layering the fabric in my head, which means the beads and threading come last:

![](https://storage.googleapis.com/papyrus_images/8adb2d352bad033e2df4fa8147dc0377.png)

Scatter on Spline and greyscale blending

Only after all of these (greyscale) elements are put in place I start exploring the colors and shading of each of the outputs (color, metallic, roughness, normal, height, AO and opacity). The coloring for this one has been a lot of fun. The "Color Base" section features a switch that allows users to switch between a multi-color and a simplified version of the base textile. The area to the right shows the coloring of the woven elements and masks out the beading as well:

![](https://storage.googleapis.com/papyrus_images/4d6cd93fa1d785cc57d9ae90f4714226.png)

Color Base and Swatches

If you're seeing something like this for the first time, it can feel a bit overwhelming, which is why I'll create a walkthrough soon, going through the process step by step and showing the different values of the nodes along the way.

  

Substance Tips and Tricks
-------------------------

If you're a beginner in 3D, especially with Substance, you may want to start with some of these tutorials. They have helped me either learn new skills or improve my existing ones:

*   [Texture Maps Explained](https://www.youtube.com/watch?v=PjGCtnEDDeU) (in detail)
    
*   [Substance Designer Beginner Course](https://www.youtube.com/watch?v=At3FoFcuN6k&list=PLB0wXHrWAmCxBw92VSRjqsbqYXgkF8puC)
    
*   [Substance Designer Quick Tips](https://www.youtube.com/watch?v=Q9mEcCWsOQc&list=PLB0wXHrWAmCy457vxKM4rQuJ-nvYm9j4M&index=36)
    
*   [Texturing Helper Playlist](https://www.youtube.com/watch?v=odpK2ipBaPo&list=PLh1Y8sECSz_9VLjIkE-ABV9WITiVW_svA) (This is my personal collection of YouTube videos that have helped me along the way.)
    

  

Final Rendering Setup - Quick Brief
-----------------------------------

Putting together the final renderings is still a whole different task from producing the texture maps in Substance Designer. For Sea Breeze, I created a simple scene that I felt fit the Nordic maritime vibe of the collection, designed by [Laura](https://www.senkdesign.com/about) (please check [her TikTok](https://www.tiktok.com/@senkdesign) for a bunch of entertaining and cool videos she creates around her excellent work).

I do my final renderings in [Blender 3D](https://www.blender.org/download/), an open-source powerhouse of a software. What matters most for getting high-quality renderings are:

1.  **Good Lighting**  
    I usually set up an HDRi for general lighting and use area and point lights for detail lighting in the area that matters most to my final shot.
    
2.  **High-Resolution Textures**  
    For game applications, I would never export texture maps beyond 2 K resolution. However, for renderings, I make exceptions and use the 4 K export. 8k is way beyond the point of good and evil, and it slows down performance too much for a barely noticeable improvement online (most platforms have upload limitations, and the details won't show anyway).
    

![](https://storage.googleapis.com/papyrus_images/9dd00d9364e714ad501fe4fb1a97f57d.png)

Here are the final results of my favorite fabric from the collection, from different angles:

![](https://storage.googleapis.com/papyrus_images/32d743b89384092f8be45852f25b7fe3.png)

I enjoy rendering different shots because I usually like to have the option to choose between various options for the different applications or further content I create.

![](https://storage.googleapis.com/papyrus_images/53c3ebf509e7cae9d225942a502f216e.png)

Here is the final animated version on [TikTok](https://www.tiktok.com/@stellaachenbach/video/7474943303599803670) showcasing No3 of Sea Breeze. Please like and follow if you enjoy this content.

* * *

Support Me 🩷
-------------

If you enjoy my writing, please consider supporting me. There are several ways of doing so, and not all of them cost money:

1.  Subscribe to [this blog](https://paragraph.com/@stellaachenbach). Thank you if you have already subscribed.
    
2.  Follow me on [**Farcaster**](https://warpcast.com/stellaachenbach), [**YouTube**](https://www.youtube.com/@stellaachenbach)**,** and/or [**TikTok**](https://www.tiktok.com/@stellaachenbach).
    
3.  Get my [free or paid membership tier](https://app.unlock-protocol.com/checkout?id=dee43974-75e5-46a3-9c77-748e091779ad) powered by Unlock Protocol (it will unlock parts of my WIP website).
    
4.  Leave a tip using the recently implemented system here on Paragraph by clicking the "Support" button at the top of the article and leaving a tip. Thank you if you have already done so.