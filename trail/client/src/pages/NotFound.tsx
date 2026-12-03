import { Button, Grid, go } from '../components/ui';

export default function NotFound() {
  return (
    <div className="notfound"><Grid />
      <div className="nf-box"><h1>Page not found</h1><p>That page doesn't exist. Let's get you back home.</p>
        <Button variant="primary" onClick={() => go('#/')} label="Back home">Back home</Button></div>
    </div>
  );
}
