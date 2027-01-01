import "./style.css"
import {connection} from "next/server"
export const metadata={title:"RFC 13 | Volunteer portal"}
export default async function Layout({children}:{children:React.ReactNode}){
 await connection() // the content rules need a fresh page each time
 return <html lang="en"><body>{children}</body></html>
}
