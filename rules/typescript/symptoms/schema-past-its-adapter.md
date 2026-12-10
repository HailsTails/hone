# Schema past its adapter

A `z.infer` type is not a business-logic type: it is not our own type, and it puts an outside dependency's type in a signature.

> "json and Zod indicate a boundary about external behaviour. Same with clock."
>
> "Zod is the wire. We can use infer to create a native type we then use on an adapter to create our domain object."
