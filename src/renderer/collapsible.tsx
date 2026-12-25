// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

// Adapted from https://ui.shadcn.com/docs/components/radix/collapsible
// Import only the Radix primitive used by the renderer.
import React from 'react'
import * as Primitive from '@radix-ui/react-collapsible'

export function Collapsible(props:React.ComponentProps<typeof Primitive.Root>){
 return <Primitive.Root data-slot="collapsible" {...props}/>
}

export function CollapsibleTrigger(props:React.ComponentProps<typeof Primitive.Trigger>){
 return <Primitive.Trigger data-slot="collapsible-trigger" {...props}/>
}

export function CollapsibleContent(props:React.ComponentProps<typeof Primitive.Content>){
 return <Primitive.Content data-slot="collapsible-content" {...props}/>
}
