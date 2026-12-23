import { Toaster as Sonner, type ToasterProps } from "sonner"

/** One line at the bottom of the page, usually with Undo. */
function Toaster(props: ToasterProps) {
  return (
    <Sonner
      position="bottom-center"
      duration={10_000}
      visibleToasts={1}
      // Above the box for a note at the bottom of a phone.
      mobileOffset={{ bottom: 84, left: 0, right: 0 }}
      // Below menus and boxes, or on a phone it lies on their last button.
      style={{ zIndex: 40, fontFamily: "inherit" }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast: "flex w-fit! inset-x-0 mx-auto items-center gap-4 rounded-[10px] bg-primary py-2.5 pr-3.5 pl-4 text-sm text-primary-foreground shadow-menu",
          actionButton: "font-medium underline underline-offset-2 max-md:-my-2.5 max-md:min-h-11",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
