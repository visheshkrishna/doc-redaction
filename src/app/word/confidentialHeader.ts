export async function insertConfidentialHeader(): Promise<boolean> {
    return await Word.run(async (context) => {
      // Targeting first section without taking more memory
      const section = context.document.sections.getFirst();
      const header = section.getHeader(Word.HeaderFooterType.primary);
  
      // loading 'text' to check for existing header to avoid duplicates
      header.load("text");
      
      try {
        await context.sync();
  
        // prevent double-inserting if the user clicks the button twice
        if (header.text?.includes("CONFIDENTIAL DOCUMENT")) {
          return true;
        }
  
        // chain the formatting
        const para = header.insertParagraph("CONFIDENTIAL DOCUMENT", "Start");
        
        para.font.set({
          bold: true,
          size: 16,
          color: "#8B0000",
          name: "Segoe UI"
        });
        
        para.alignment = "Centered" as any;
  
        await context.sync();
        return true;
      } catch (error) {
        // word web has restricted access to the header
        // return false so the main redaction process can still continue.
        console.warn("Header access restricted by host:", error);
        return false;
      }
    });
  }