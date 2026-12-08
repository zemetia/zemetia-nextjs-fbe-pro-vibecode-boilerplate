'use client';

import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import type { ComponentProps } from 'react';
import { Toaster as SonnerToaster } from 'sonner';

type ToasterProps = ComponentProps<typeof SonnerToaster>;

export function Toaster(props: ToasterProps) {
  return (
    <SonnerToaster
      theme="dark"
      richColors
      position="bottom-right"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      toastOptions={{
        classNames: {
          toast:
            'font-sans! rounded-lg! border-border! bg-popover! text-popover-foreground! shadow-lg!',
          title: 'text-foreground! font-medium!',
          description: 'text-muted-foreground!',
          actionButton: 'bg-primary! text-primary-foreground! font-medium!',
          cancelButton: 'bg-secondary! text-secondary-foreground!',
          closeButton: 'border-border! bg-secondary! text-muted-foreground! hover:text-foreground!',
        },
      }}
      {...props}
    />
  );
}

Toaster.displayName = 'Toaster';
