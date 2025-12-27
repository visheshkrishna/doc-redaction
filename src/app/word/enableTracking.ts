export async function enableTrackingChanges(): Promise<boolean> {
  // Check if WordApi 1.5 is supported
  const supported = Office.context.requirements.isSetSupported("WordApi", "1.5");
  
  if (!supported) {
    return false;
  }
  
  try {
    await Word.run(async (context) => {
      // enable tracking mode
      context.document.changeTrackingMode = Word.ChangeTrackingMode.trackAll;
      await context.sync();
    });
    
    return true;
  } catch (err: any) {
    // fallback to trackRevisions if changeTrackingMode fails(legacy approach)
    try {
      await Word.run(async (context) => {
        context.document.trackRevisions = true;
        await context.sync();
      });
      return true;
    } catch (fallbackErr: any) {
      // log both errors for debugging
      console.warn("Failed to enable tracking changes with changeTrackingMode:", err);
      console.warn("Failed to enable tracking changes with trackRevisions:", fallbackErr);
      if (err?.debugInfo) {
        console.warn("Debug info (changeTrackingMode):", err.debugInfo);
      }
      if (fallbackErr?.debugInfo) {
        console.warn("Debug info (trackRevisions):", fallbackErr.debugInfo);
      }
      return false;
    }
  }
}
  